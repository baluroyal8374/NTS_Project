package com.nts.hrms.service;

import com.nts.hrms.model.*;
import com.nts.hrms.repository.*;
import com.nts.hrms.util.AppTime;
import com.nts.hrms.util.FormData;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.codec.multipart.FilePart;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.reactive.TransactionSynchronization;
import org.springframework.transaction.reactive.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;

/** Profile rules: education, experience, daily work log, Google Sheet link, and HR verification. */
@Service
@RequiredArgsConstructor
public class ProfileService {
    /** Most qualifications, and most companies, one person can keep. */
    static final int MAX_ROWS = 10;
    /** Employees can add or delete work-log entries only for today and this many days back. HR has no limit. */
    static final int LOG_WINDOW_DAYS = 7;
    private static final int MAX_LOGS_PER_DAY = 20;
    private static final BigDecimal DAY_HOURS = BigDecimal.valueOf(24);
    private static final String PENDING = "PENDING";
    private static final Set<String> DOC_STATUS = Set.of("PENDING", "VERIFIED", "REJECTED");
    private static final Set<String> LOG_STATUS = Set.of("DONE", "IN_PROGRESS", "BLOCKED");
    private static final Set<String> KINDS = Set.of("INTERNSHIP", "JOB");
    private static final String SHEET_PREFIX = "https://docs.google.com/spreadsheets/";
    private static final Map<String, String> OK = Map.of("status", "ok");

    private final EducationRepo edu;
    private final ExperienceRepo exp;
    private final WorkLogRepo logs;
    private final SheetRepo sheets;
    private final FileStore files;
    private final UserRepo users;
    private final AuditService audit;

    private record Owned(String owner, String path) {}
    private record Draft<T>(T row, Mono<FilePart> file) {}
    private record Saved(List<Education> edu, List<Experience> exp) {}

    // ---------------- read ----------------
    public Mono<ProfileBundle> bundle(String user, String role, String month) {
        return Mono.defer(() -> {
            YearMonth ym = month(month);
            return Mono.zip(
                            edu.findByUserCodeOrderByPassingYearDesc(user).collectList(),
                            exp.findByUserCodeOrderByStartDateDesc(user).collectList(),
                            logs.findByUserCodeAndLogDateBetweenOrderByLogDateDesc(user, ym.atDay(1), ym.atEndOfMonth()).collectList(),
                            sheets.findByUserCode(user).map(SheetLink::getUrl).defaultIfEmpty(""),
                            users.findFresherDeclaration(user).hasElement())
                    .map(t -> ProfileBundle.builder().role(role).education(t.getT1()).experience(t.getT2())
                            .logs(t.getT3()).sheet(t.getT4()).fresher(t.getT5()).logWindowDays(LOG_WINDOW_DAYS).build());
        });
    }

    // ---------------- education + experience: ONE save for up to 10 + 10 rows ----------------
    /**
     * Form fields are numbered by the row's position on screen:
     * edu.0.qualification, edu.0.institution, edu.0.passingYear, edu.0.score, edu.0.file, edu.1..., and
     * exp.0.kind, exp.0.company, exp.0.roleTitle, exp.0.startDate, exp.0.endDate, exp.0.current, exp.0.notes, exp.0.file, ...
     * The optional fresher=true field declares that the user has no previous experience.
     * The declaration and any new education and experience records are saved in one transaction.
     * If anything fails, the files stored for this request are removed again.
     */
    @Transactional
    public Mono<Map<String, Integer>> saveBackground(String user, String role, FormData f) {
        return Mono.defer(() -> {
            requireStaff(role);
            List<Draft<Education>> eds = new ArrayList<>();
            List<Draft<Experience>> xs = new ArrayList<>();
            for (int i = 0; i < MAX_ROWS; i++) {
                String e = "edu." + i + ".", x = "exp." + i + ".";
                if (!f.text(e + "qualification").isEmpty())
                    eds.add(new Draft<>(eduRow(user, f, e, "Qualification " + (i + 1)), f.file(e + "file")));
                if (!f.text(x + "kind").isEmpty())
                    xs.add(new Draft<>(expRow(user, f, x, "Company " + (i + 1)), f.file(x + "file")));
            }
            boolean declaring = "true".equalsIgnoreCase(f.text("fresher"));
            if (eds.isEmpty() && xs.isEmpty() && !declaring)
                throw bad("Fill in a qualification or company, or select the fresher declaration.");
            if (declaring && !xs.isEmpty())
                throw bad("A fresher declaration requires no previous experience.");

            // Serialize background saves for this user before checking for conflicting records.
            return users.lockStaffProfile(user).switchIfEmpty(Mono.error(notFound()))
                    .flatMap(userId -> users.findFresherDeclaration(user).hasElement()
                            .flatMap(fresher -> {
                                if (fresher && !xs.isEmpty())
                                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                                            "Your fresher declaration is locked.");
                                Mono<Void> declaration = declaring && !fresher
                                        ? users.declareFresher(userId).then() : Mono.empty();
                                return checkBackgroundCounts(user, eds.size(), xs.size(), declaring)
                                        .then(Mono.defer(() -> saveBackgroundRows(eds, xs, declaration)));
                            }));
        });
    }

    private Mono<Void> checkBackgroundCounts(String user, int education, int experience, boolean declaring) {
        return exp.countByUserCode(user).flatMap(count -> {
            if (declaring && count > 0)
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "A fresher declaration requires no previous experience.");
            if (count + experience > MAX_ROWS)
                throw bad("You can keep at most " + MAX_ROWS + " companies (you already have " + count + ")");
            return edu.countByUserCode(user).doOnNext(n -> {
                if (n + education > MAX_ROWS)
                    throw bad("You can keep at most " + MAX_ROWS + " qualifications (you already have " + n + ")");
            });
        }).then();
    }

    private Mono<Map<String, Integer>> saveBackgroundRows(List<Draft<Education>> eds,
                                                           List<Draft<Experience>> xs, Mono<Void> declaration) {
        List<String> stored = new CopyOnWriteArrayList<>();
        return storeEdu(eds, stored)
                .flatMap(el -> storeExp(xs, stored).map(xl -> new Saved(el, xl)))
                .flatMap(s -> edu.saveAll(s.edu()).collectList()
                        .then(exp.saveAll(s.exp()).collectList())
                        .then(declaration)
                        .thenReturn(Map.of("education", s.edu().size(), "experience", s.exp().size())))
                .onErrorResume(err -> Flux.fromIterable(stored).concatMap(files::delete)
                        .then(Mono.<Map<String, Integer>>error(err)));
    }

    private Mono<List<Education>> storeEdu(List<Draft<Education>> ds, List<String> stored) {
        return Flux.fromIterable(ds)
                .concatMap(d -> keep(d.file(), stored).map(p -> d.row().toBuilder().filePath(p.orElse(null)).build()))
                .collectList();
    }

    private Mono<List<Experience>> storeExp(List<Draft<Experience>> ds, List<String> stored) {
        return Flux.fromIterable(ds)
                .concatMap(d -> keep(d.file(), stored).map(p -> d.row().toBuilder().filePath(p.orElse(null)).build()))
                .collectList();
    }

    private Mono<Optional<String>> keep(Mono<FilePart> part, List<String> stored) {
        return files.save(part).doOnNext(stored::add).map(Optional::of).defaultIfEmpty(Optional.empty());
    }

    private static Education eduRow(String user, FormData f, String p, String label) {
        String qualification = req(f.text(p + "qualification"), label + ": Qualification", 30);
        String institution = req(f.text(p + "institution"), label + ": Institution", 120);
        int year = year(f.text(p + "passingYear"), label);
        String score = opt(f.text(p + "score"), label + ": Percentage / CGPA", 20);
        if (!f.hasFile(p + "file"))
            throw bad(label + ": please attach the certificate (PDF, JPG or PNG, max 5 MB)");
        return Education.builder().userCode(user).qualification(qualification).institution(institution)
                .passingYear(year).score(score).status(PENDING).build();
    }

    private static Experience expRow(String user, FormData f, String p, String label) {
        String kind = f.text(p + "kind").toUpperCase();
        if (!KINDS.contains(kind)) throw bad(label + ": Type must be Internship or Job");
        String company = req(f.text(p + "company"), label + ": Company", 120);
        String title = req(f.text(p + "roleTitle"), label + ": Role", 80);
        LocalDate start = date(f.text(p + "startDate"), label + ": From date");
        boolean current = "true".equalsIgnoreCase(f.text(p + "current"));
        LocalDate end = current ? null : date(f.text(p + "endDate"), label + ": To date (or tick Currently working here)");
        if (start.isAfter(LocalDate.now(AppTime.IST))) throw bad(label + ": From date cannot be in the future");
        if (end != null && end.isBefore(start)) throw bad(label + ": To date cannot be before From date");
        String notes = opt(f.text(p + "notes"), label + ": Responsibilities", 500);
        return Experience.builder().userCode(user).kind(kind).company(company).roleTitle(title)
                .startDate(start).endDate(end).current(current).notes(notes).status(PENDING).build();
    }

    public Mono<Map<String, String>> deleteEducation(String user, Long id) {
        return edu.findByIdAndUserCode(id, user).switchIfEmpty(Mono.error(notFound()))
                .flatMap(e -> {
                    if ("VERIFIED".equals(e.getStatus())) return Mono.<Void>error(locked());
                    return edu.delete(e).then(files.delete(e.getFilePath()));
                })
                .thenReturn(OK);
    }

    public Mono<Map<String, String>> deleteExperience(String user, Long id) {
        return exp.findByIdAndUserCode(id, user).switchIfEmpty(Mono.error(notFound()))
                .flatMap(x -> {
                    if ("VERIFIED".equals(x.getStatus())) return Mono.<Void>error(locked());
                    return exp.delete(x).then(files.delete(x.getFilePath()));
                })
                .thenReturn(OK);
    }

    // ---------------- attach or replace the file of a saved row ----------------
    /** For rows saved without a file (or with a wrong one). A new file puts the row back to PENDING for HR. */
    public Mono<Map<String, String>> attachFile(String user, String role, String type, Long id, Mono<FilePart> part) {
        return Mono.defer(() -> {
            requireStaff(role);
            Mono<Void> op = switch (type) {
                case "education" -> edu.findByIdAndUserCode(id, user).switchIfEmpty(Mono.error(notFound()))
                        .flatMap(e -> newFile(e.getStatus(), part)
                                .flatMap(name -> edu.save(e.toBuilder().filePath(name).status(PENDING).build())
                                        .onErrorResume(err -> files.delete(name).then(Mono.<Education>error(err)))
                                        .flatMap(saved -> files.delete(e.getFilePath()).thenReturn(saved))))
                        .then();
                case "experience" -> exp.findByIdAndUserCode(id, user).switchIfEmpty(Mono.error(notFound()))
                        .flatMap(x -> newFile(x.getStatus(), part)
                                .flatMap(name -> exp.save(x.toBuilder().filePath(name).status(PENDING).build())
                                        .onErrorResume(err -> files.delete(name).then(Mono.<Experience>error(err)))
                                        .flatMap(saved -> files.delete(x.getFilePath()).thenReturn(saved))))
                        .then();
                default -> Mono.error(notFound());
            };
            return op.thenReturn(OK);
        });
    }

    private Mono<String> newFile(String status, Mono<FilePart> part) {
        if ("VERIFIED".equals(status))
            return Mono.error(new ResponseStatusException(HttpStatus.CONFLICT,
                    "HR has verified this document, so its file cannot be replaced. Ask HR to reset it first."));
        return files.save(part).switchIfEmpty(Mono.error(bad("Please choose a PDF, JPG or PNG file")));
    }

    // ---------------- work log ----------------
    /** Employees, interns and students: today and the last LOG_WINDOW_DAYS days only. */
    public Mono<WorkLog> addLog(String user, WorkLogReq r) { return saveLog(user, r, true); }

    /** HR: any date (not in the future), for any existing person. */
    @Transactional
    public Mono<WorkLog> adminAddLog(String actor, AdminLogReq r) {
        return Mono.defer(() -> {
            if (r == null || r.userCode() == null || r.userCode().isBlank()) throw bad("Choose a person");
            String code = r.userCode().trim().toUpperCase();
            return users.findByUserCode(code).switchIfEmpty(Mono.error(bad("Unknown person " + code)))
                    .flatMap(u -> saveLog(code, new WorkLogReq(r.logDate(), r.task(), r.hours(), r.status()), false))
                    .flatMap(saved -> audit.record(actor, "WORK_LOG_ADDED", saved.getUserCode(),
                            workLogDetails(saved)).thenReturn(saved));
        });
    }

    private Mono<WorkLog> saveLog(String user, WorkLogReq r, boolean limited) {
        return Mono.defer(() -> {
            if (r == null || r.logDate() == null) throw bad("Date is required");
            LocalDate today = LocalDate.now(AppTime.IST);
            if (r.logDate().isAfter(today)) throw bad("Date cannot be in the future");
            if (limited && r.logDate().isBefore(today.minusDays(LOG_WINDOW_DAYS)))
                throw bad("You can add work-log entries for today and the last " + LOG_WINDOW_DAYS + " days only. Ask HR to add older entries.");
            String task = req(r.task(), "Task", 200);
            if (r.hours() == null || r.hours().signum() <= 0 || r.hours().compareTo(DAY_HOURS) > 0)
                throw bad("Hours must be more than 0 and at most 24");
            String status = logStatus(r.status() == null ? "DONE" : r.status());
            BigDecimal hours = r.hours().setScale(1, RoundingMode.HALF_UP);
            return logs.findByUserCodeAndLogDate(user, r.logDate()).collectList().flatMap(day -> {
                BigDecimal sum = day.stream().map(WorkLog::getHours).reduce(BigDecimal.ZERO, BigDecimal::add);
                if (day.size() >= MAX_LOGS_PER_DAY)
                    return Mono.<WorkLog>error(bad("At most " + MAX_LOGS_PER_DAY + " entries per day"));
                if (sum.add(hours).compareTo(DAY_HOURS) > 0)
                    return Mono.<WorkLog>error(bad("That day would have more than 24 hours (" + sum + " h already logged)"));
                LocalDateTime now = LocalDateTime.now(AppTime.IST).withNano(0);
                return logs.save(WorkLog.builder().userCode(user).logDate(r.logDate()).task(task)
                        .hours(hours).status(status)
                        .inProgressAt("IN_PROGRESS".equals(status) ? now : null)
                        .completedAt("DONE".equals(status) ? now : null).build());
            });
        });
    }

    /** An open entry can be completed even after the add/delete window closes. */
    @Transactional
    public Mono<WorkLog> updateLogStatus(String user, Long id, StatusReq r) {
        return Mono.defer(() -> {
            String status = logStatus(r == null ? null : r.status());
            LocalDateTime now = LocalDateTime.now(AppTime.IST).withNano(0);
            return logs.updateOpenStatus(id, user, status, now)
                    .then(Mono.defer(() -> logs.findByIdAndUserCode(id, user)))
                    .switchIfEmpty(Mono.error(notFound()))
                    .flatMap(log -> status.equals(log.getStatus())
                            ? Mono.just(log)
                            : Mono.error(new ResponseStatusException(HttpStatus.CONFLICT, "This work log is already completed")));
        });
    }

    private static String logStatus(String value) {
        if (value == null) throw bad("Status is required");
        String status = value.trim().toUpperCase(Locale.ROOT);
        if (!LOG_STATUS.contains(status)) throw bad("Status must be Completed, In progress or Blocked");
        return status;
    }

    /** Own entry, only inside the same window as adding. Older entries are locked for the employee. */
    public Mono<Map<String, String>> deleteLog(String user, Long id) {
        return logs.findByIdAndUserCode(id, user).switchIfEmpty(Mono.error(notFound()))
                .flatMap(w -> {
                    if (w.getLogDate().isBefore(LocalDate.now(AppTime.IST).minusDays(LOG_WINDOW_DAYS)))
                        return Mono.<Void>error(new ResponseStatusException(HttpStatus.CONFLICT,
                                "Entries older than " + LOG_WINDOW_DAYS + " days are locked. Ask HR to remove it."));
                    return logs.delete(w);
                })
                .thenReturn(OK);
    }

    /** HR: every person's entries of a month, or one person's. */
    public Flux<WorkLog> adminLogs(String month, String userCode) {
        return Flux.defer(() -> {
            YearMonth ym = month(month);
            return userCode == null || userCode.isBlank()
                    ? logs.findByLogDateBetweenOrderByLogDateDesc(ym.atDay(1), ym.atEndOfMonth())
                    : logs.findByUserCodeAndLogDateBetweenOrderByLogDateDesc(userCode.trim().toUpperCase(), ym.atDay(1), ym.atEndOfMonth());
        });
    }

    @Transactional
    public Mono<Map<String, String>> adminDeleteLog(String actor, Long id) {
        return logs.lockById(id).switchIfEmpty(Mono.error(notFound()))
                .flatMap(row -> logs.delete(row).then(audit.record(actor, "WORK_LOG_DELETED",
                        row.getUserCode(), workLogDetails(row)))).thenReturn(OK);
    }

    private static String workLogDetails(WorkLog row) {
        return "Work log #" + row.getId() + " · " + row.getLogDate() + " · " + row.getHours() + " h · " + row.getStatus();
    }

    // ---------------- Google Sheet link ----------------
    public Mono<Map<String, String>> saveSheet(String user, SheetReq r) {
        return Mono.defer(() -> {
            String url = r == null || r.url() == null ? "" : r.url().trim();
            if (!url.isEmpty() && (!url.startsWith(SHEET_PREFIX) || url.length() > 500 || url.matches(".*\\s.*")))
                throw bad("Please paste a Google Sheets link (it starts with " + SHEET_PREFIX + ")");
            return sheets.findByUserCode(user).map(Optional::of).defaultIfEmpty(Optional.empty())
                    .flatMap(cur -> {
                        if (url.isEmpty()) return cur.map(s -> sheets.delete(s)).orElse(Mono.<Void>empty());
                        SheetLink link = cur.orElseGet(() -> SheetLink.builder().userCode(user).build());
                        return sheets.save(link.toBuilder().url(url).build()).then();
                    })
                    .thenReturn(OK);
        });
    }

    // ---------------- file download (owner or HR) ----------------
    public Mono<ResponseEntity<Resource>> file(String user, String role, String type, Long id) {
        Mono<Owned> row = switch (type) {
            case "education" -> edu.findById(id).map(e -> new Owned(e.getUserCode(), e.getFilePath()));
            case "experience" -> exp.findById(id).map(x -> new Owned(x.getUserCode(), x.getFilePath()));
            default -> Mono.empty();
        };
        return row.filter(o -> o.path() != null && (o.owner().equals(user) || "ADMIN".equals(role)))
                .switchIfEmpty(Mono.error(notFound()))
                .flatMap(o -> files.serve(o.path()));
    }

    // ---------------- HR: verification queue ----------------
    public Flux<String> fresherUserCodes() { return users.findFresherUserCodes(); }

    public Flux<DocRow> documents(String status) {
        boolean all = "ALL".equalsIgnoreCase(status);
        Flux<DocRow> e = (all ? edu.findAll() : edu.findByStatus(PENDING)).map(DocRow::fromEdu);
        Flux<DocRow> x = (all ? exp.findAll() : exp.findByStatus(PENDING)).map(DocRow::fromExp);
        return Flux.concat(e, x).sort(Comparator.comparing(DocRow::getUserCode).thenComparing(DocRow::getType));
    }

    @Transactional
    public Mono<DocRow> setStatus(String actor, String type, Long id, String status) {
        String s = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        if (!DOC_STATUS.contains(s)) return Mono.error(bad("Status must be PENDING, VERIFIED or REJECTED"));
        return switch (type) {
            case "education" -> edu.lockById(id).switchIfEmpty(Mono.error(notFound()))
                    .flatMap(row -> review(actor, DocRow.fromEdu(row), s,
                            edu.save(row.toBuilder().status(s).build()).map(DocRow::fromEdu)));
            case "experience" -> exp.lockById(id).switchIfEmpty(Mono.error(notFound()))
                    .flatMap(row -> review(actor, DocRow.fromExp(row), s,
                            exp.save(row.toBuilder().status(s).build()).map(DocRow::fromExp)));
            default -> Mono.error(notFound());
        };
    }

    private Mono<DocRow> review(String actor, DocRow previous, String status, Mono<DocRow> save) {
        if (status.equals(previous.getStatus())) return Mono.just(previous);
        return save.flatMap(saved -> audit.record(actor, "DOCUMENT_REVIEWED", saved.getUserCode(),
                documentDetails(saved) + " · " + previous.getStatus() + " → " + status).thenReturn(saved));
    }

    @Transactional
    public Mono<Map<String, String>> adminDelete(String actor, String type, Long id) {
        Mono<Void> op = switch (type) {
            case "education" -> edu.lockById(id).switchIfEmpty(Mono.error(notFound()))
                    .flatMap(row -> edu.delete(row).then(auditDeletion(actor, DocRow.fromEdu(row), row.getFilePath())));
            case "experience" -> exp.lockById(id).switchIfEmpty(Mono.error(notFound()))
                    .flatMap(row -> exp.delete(row).then(auditDeletion(actor, DocRow.fromExp(row), row.getFilePath())));
            default -> Mono.error(notFound());
        };
        return op.thenReturn(OK);
    }

    private Mono<Void> auditDeletion(String actor, DocRow row, String filePath) {
        Mono<Void> auditWrite = audit.record(actor, "DOCUMENT_DELETED", row.getUserCode(), documentDetails(row));
        if (filePath == null) return auditWrite;
        return auditWrite.then(TransactionSynchronizationManager.forCurrentTransaction().doOnNext(manager ->
                manager.registerSynchronization(new TransactionSynchronization() {
                    @Override public Mono<Void> afterCommit() { return files.delete(filePath); }
                })).then());
    }

    private static String documentDetails(DocRow row) { return row.getType() + " #" + row.getId(); }

    // ---------------- helpers ----------------
    private static void requireStaff(String role) {
        if ("STUDENT".equals(role) || "ADMIN".equals(role))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Certificates and experience are for interns and employees");
    }
    private static YearMonth month(String m) {
        try { return m == null || m.isBlank() ? YearMonth.now(AppTime.IST) : YearMonth.parse(m); }
        catch (DateTimeParseException e) { throw bad("Month must look like 2026-11"); }
    }
    private static LocalDate date(String v, String label) {
        try { return LocalDate.parse(v); } catch (DateTimeParseException e) { throw bad(label + " is required (use the date picker)"); }
    }
    private static int year(String v, String label) {
        try {
            int y = Integer.parseInt(v.trim());
            if (y < 1960 || y > LocalDate.now(AppTime.IST).getYear() + 6) throw bad(label + ": Passing year looks wrong");
            return y;
        } catch (NumberFormatException e) { throw bad(label + ": Passing year is required"); }
    }
    private static String req(String v, String label, int max) {
        if (v == null || v.isBlank()) throw bad(label + " is required");
        if (v.trim().length() > max) throw bad(label + " is too long (max " + max + " characters)");
        return v.trim();
    }
    private static String opt(String v, String label, int max) {
        return v == null || v.isBlank() ? null : req(v, label, max);
    }
    private static ResponseStatusException bad(String m) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, m); }
    private static ResponseStatusException notFound() { return new ResponseStatusException(HttpStatus.NOT_FOUND, "Not found"); }
    private static ResponseStatusException locked() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "HR has verified this document, so it cannot be deleted. Ask HR to reject or reset it first.");
    }
}
