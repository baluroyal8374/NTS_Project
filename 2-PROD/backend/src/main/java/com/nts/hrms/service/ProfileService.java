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
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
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
                            sheets.findByUserCode(user).map(SheetLink::getUrl).defaultIfEmpty(""))
                    .map(t -> ProfileBundle.builder().role(role).education(t.getT1()).experience(t.getT2())
                            .logs(t.getT3()).sheet(t.getT4()).build());
        });
    }

    // ---------------- education + experience: ONE save for up to 10 + 10 rows ----------------
    /**
     * Form fields are numbered by the row's position on screen:
     * edu.0.qualification, edu.0.institution, edu.0.passingYear, edu.0.score, edu.0.file, edu.1..., and
     * exp.0.kind, exp.0.company, exp.0.roleTitle, exp.0.startDate, exp.0.endDate, exp.0.current, exp.0.notes, exp.0.file, ...
     * Everything is checked first, and then saved in ONE database transaction: either all rows are saved or none.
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
            if (eds.isEmpty() && xs.isEmpty())
                throw bad("Nothing to save yet. Fill in at least one qualification or company.");

            return Mono.zip(edu.countByUserCode(user), exp.countByUserCode(user)).flatMap(c -> {
                if (c.getT1() + eds.size() > MAX_ROWS)
                    return Mono.<Map<String, Integer>>error(bad("You can keep at most " + MAX_ROWS + " qualifications (you already have " + c.getT1() + ")"));
                if (c.getT2() + xs.size() > MAX_ROWS)
                    return Mono.<Map<String, Integer>>error(bad("You can keep at most " + MAX_ROWS + " companies (you already have " + c.getT2() + ")"));
                List<String> stored = new CopyOnWriteArrayList<>();
                return storeEdu(eds, stored)
                        .flatMap(el -> storeExp(xs, stored).map(xl -> new Saved(el, xl)))
                        .flatMap(s -> edu.saveAll(s.edu()).collectList()
                                .then(exp.saveAll(s.exp()).collectList())
                                .thenReturn(Map.of("education", s.edu().size(), "experience", s.exp().size())))
                        .onErrorResume(err -> Flux.fromIterable(stored).concatMap(files::delete)
                                .then(Mono.<Map<String, Integer>>error(err)));
            });
        });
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

    // ---------------- work log ----------------
    public Mono<WorkLog> addLog(String user, WorkLogReq r) {
        return Mono.defer(() -> {
            if (r == null || r.logDate() == null) throw bad("Date is required");
            if (r.logDate().isAfter(LocalDate.now(AppTime.IST))) throw bad("Date cannot be in the future");
            String task = req(r.task(), "Task", 200);
            if (r.hours() == null || r.hours().signum() <= 0 || r.hours().compareTo(BigDecimal.valueOf(24)) > 0)
                throw bad("Hours must be more than 0 and at most 24");
            String status = r.status() == null ? "DONE" : r.status().toUpperCase();
            if (!LOG_STATUS.contains(status)) throw bad("Status must be Done, In progress or Blocked");
            return logs.save(WorkLog.builder().userCode(user).logDate(r.logDate()).task(task)
                    .hours(r.hours().setScale(1, RoundingMode.HALF_UP)).status(status).build());
        });
    }

    public Mono<Map<String, String>> deleteLog(String user, Long id) {
        return logs.findByIdAndUserCode(id, user).switchIfEmpty(Mono.error(notFound()))
                .flatMap(logs::delete).thenReturn(OK);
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
    public Flux<DocRow> documents(String status) {
        boolean all = "ALL".equalsIgnoreCase(status);
        Flux<DocRow> e = (all ? edu.findAll() : edu.findByStatus(PENDING)).map(DocRow::fromEdu);
        Flux<DocRow> x = (all ? exp.findAll() : exp.findByStatus(PENDING)).map(DocRow::fromExp);
        return Flux.concat(e, x).sort(Comparator.comparing(DocRow::getUserCode).thenComparing(DocRow::getType));
    }

    public Mono<DocRow> setStatus(String type, Long id, String status) {
        String s = status == null ? "" : status.trim().toUpperCase();
        if (!DOC_STATUS.contains(s)) return Mono.error(bad("Status must be PENDING, VERIFIED or REJECTED"));
        return switch (type) {
            case "education" -> edu.findById(id).switchIfEmpty(Mono.error(notFound()))
                    .flatMap(e -> edu.save(e.toBuilder().status(s).build())).map(DocRow::fromEdu);
            case "experience" -> exp.findById(id).switchIfEmpty(Mono.error(notFound()))
                    .flatMap(x -> exp.save(x.toBuilder().status(s).build())).map(DocRow::fromExp);
            default -> Mono.error(notFound());
        };
    }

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
