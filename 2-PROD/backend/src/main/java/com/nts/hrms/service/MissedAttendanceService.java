package com.nts.hrms.service;

import com.nts.hrms.model.AppUser;
import com.nts.hrms.model.Attendance;
import com.nts.hrms.repository.AttendanceRepo;
import com.nts.hrms.repository.LeaveRepo;
import com.nts.hrms.repository.UserRepo;
import com.nts.hrms.util.AppTime;
import com.nts.hrms.util.WorkDays;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.reactive.TransactionalOperator;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Employees and interns can fill in a missed working day for {@link #GRACE_DAYS} calendar days.
 * After that a day with nothing recorded becomes Absent, including days from before this rule existed.
 * Days that already hold something, such as a check-in without a check-out, are left as they are.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MissedAttendanceService {
    static final int GRACE_DAYS = 2;
    private static final Set<String> STAFF = Set.of("EMPLOYEE", "INTERN");
    private static final String STARTED = "AUTO_ABSENT_STARTED";

    private final AttendanceRepo attendance;
    private final UserRepo users;
    private final LeaveRepo leave;
    private final PayrollService payroll;
    private final AuditService audit;
    private final DatabaseClient db;
    private final TransactionalOperator transactions;

    /** Also runs at startup, to catch up on nights when the server was down. */
    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(cron = "0 10 0 * * *", zone = "Asia/Kolkata")
    public void markExpiredDays() {
        LocalDate lastClosed = today().minusDays(GRACE_DAYS + 1);
        ruleStart().flatMapMany(start -> users.findAll().filter(MissedAttendanceService::isStaff).collectList()
                        .flatMapMany(Flux::fromIterable)
                        .concatMap(u -> transactions.transactional(markAbsent(u.userCode(), start, lastClosed))
                                .onErrorResume(error -> {
                                    log.error("Could not mark missed attendance for {}", u.userCode(), error);
                                    return Mono.just(0L);
                                })))
                .reduce(0L, Long::sum)
                .subscribe(count -> log.info("Marked {} missed day(s) absent", count),
                        error -> log.error("Marking missed attendance failed", error));
    }

    /** Days this person can still fill in, oldest first. */
    public Flux<MissedDay> open(String userCode) {
        LocalDate today = today();
        return users.findByUserCode(userCode).filter(MissedAttendanceService::isStaff)
                .flatMap(u -> history(u.userCode()))
                .flatMapMany(history -> Flux.fromStream(WorkDays.between(today.minusDays(GRACE_DAYS), today.minusDays(1)))
                        .filter(day -> history.created() == null || !day.isBefore(history.created())))
                .filterWhen(day -> attendance.findByUserCodeAndAttDate(userCode, day)
                        .hasElement().map(recorded -> !recorded))
                .map(day -> new MissedDay(day, day.plusDays(GRACE_DAYS)));
    }

    @Transactional
    public Mono<Attendance> fill(String userCode, Times request) {
        LocalDate day = request.date();
        if (day == null || request.checkIn() == null || request.checkOut() == null)
            return Mono.error(bad("Enter the check-in and check-out times"));
        if (!request.checkOut().isAfter(request.checkIn())) return Mono.error(bad("Check-out must be later than check-in"));
        LocalDate today = today();
        if (!day.isBefore(today)) return Mono.error(bad("Use Check in and Check out for today"));
        if (day.isBefore(today.minusDays(GRACE_DAYS)))
            return Mono.error(bad("Attendance can be filled in for " + GRACE_DAYS + " days only. Please contact HR"));
        if (!WorkDays.isWorkingDay(day)) return Mono.error(bad("Sunday is not a working day"));
        return users.lockAccount(userCode).filter(MissedAttendanceService::isStaff)
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.FORBIDDEN, "Only employees and interns can fill in a missed day")))
                .flatMap(u -> history(userCode).flatMap(history -> {
                    if (history.created() != null && day.isBefore(history.created()))
                        return Mono.error(bad("This day is before your account was created"));
                    return attendance.findByUserCodeAndAttDate(userCode, day).hasElement().flatMap(recorded -> recorded
                            ? Mono.error(new ResponseStatusException(HttpStatus.CONFLICT,
                                    "Attendance for this day is already recorded. Please contact HR to change it"))
                            : save(u, request));
                }));
    }

    private Mono<Attendance> save(AppUser user, Times request) {
        return attendance.save(new Attendance(null, user.userCode(), request.date(), "P",
                        request.checkIn().truncatedTo(ChronoUnit.SECONDS), request.checkOut().truncatedTo(ChronoUnit.SECONDS)))
                .flatMap(saved -> audit.record(user.userCode(), "ATTENDANCE_FILLED_LATE", user.userCode(),
                                saved.attDate() + " · In " + saved.checkIn() + " · Out " + saved.checkOut())
                        // A new paid day after month end has to reach a payslip that was already generated.
                        .then(payroll.refreshExisting(user, List.of(YearMonth.from(saved.attDate())),
                                user.userCode(), "Attendance filled in late"))
                        .thenReturn(saved));
    }

    private Mono<Long> markAbsent(String userCode, LocalDate ruleStart, LocalDate lastClosed) {
        return users.lockAccount(userCode).flatMap(u -> history(userCode)).flatMap(history -> {
            LocalDate from = history.countsFrom(ruleStart);
            if (from.isAfter(lastClosed)) return Mono.just(0L);
            Mono<Set<LocalDate>> recorded = attendance.findByUserCodeAndAttDateBetween(userCode, from, lastClosed)
                    .map(Attendance::attDate).collect(Collectors.toSet());
            // A day in a pending request waits for HR's decision. If it is rejected, the next run marks it.
            Mono<Set<LocalDate>> waiting = leave.findByUserCodeOrderByIdDesc(userCode).filter(r -> "PENDING".equals(r.status()))
                    .flatMap(r -> Flux.fromStream(WorkDays.between(r.startDate(), r.endDate()))).collect(Collectors.toSet());
            return Mono.zip(recorded, waiting).flatMap(t -> {
                List<LocalDate> missed = WorkDays.between(from, lastClosed)
                        .filter(day -> !t.getT1().contains(day) && !t.getT2().contains(day)).toList();
                if (missed.isEmpty()) return Mono.just(0L);
                return Flux.fromIterable(missed)
                        .concatMap(day -> attendance.save(new Attendance(null, userCode, day, "A", null, null)))
                        .then(audit.record("SYSTEM", "ATTENDANCE_AUTO_ABSENT", userCode, missed.size() + " unmarked day(s) → A · "
                                + missed.getFirst() + (missed.size() > 1 ? " to " + missed.getLast() : "")
                                + " · Not filled in within " + GRACE_DAYS + " days"))
                        .thenReturn((long) missed.size());
            });
        });
    }

    /** The first day the rule ran: the starting point for people with no other known start. */
    private Mono<LocalDate> ruleStart() {
        return db.sql("SELECT DATE(MIN(occurred_at)) AS day FROM hr_audit_log WHERE action = :action").bind("action", STARTED)
                .map((r, m) -> Optional.ofNullable(r.get("day", LocalDate.class))).one()
                .flatMap(Mono::justOrEmpty)
                .switchIfEmpty(Mono.defer(() -> audit.record("SYSTEM", STARTED, "ATTENDANCE",
                        "Missed days are marked absent after " + GRACE_DAYS + " days").thenReturn(today())));
    }

    private Mono<History> history(String userCode) {
        return db.sql("""
                SELECT (SELECT DATE(MAX(occurred_at)) FROM hr_audit_log
                        WHERE action = 'ACCOUNT_CREATED' AND target = :user) AS created,
                       (SELECT MIN(att_date) FROM attendance WHERE user_code = :user) AS first_recorded
                """).bind("user", userCode)
                .map((r, m) -> new History(r.get("created", LocalDate.class), r.get("first_recorded", LocalDate.class))).one();
    }

    private static boolean isStaff(AppUser user) { return STAFF.contains(user.role()); }
    private static LocalDate today() { return LocalDate.now(AppTime.IST); }
    private static ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }

    /** There is no joining date on an account, so the start is taken from what the portal recorded. */
    private record History(LocalDate created, LocalDate firstRecorded) {
        /** The day the account was created is not counted. Accounts older than the audit log have no creation entry. */
        LocalDate countsFrom(LocalDate ruleStart) {
            if (created != null) return created.plusDays(1);
            return firstRecorded != null ? firstRecorded : ruleStart;
        }
    }
    public record MissedDay(LocalDate date, LocalDate lastDay) {}
    public record Times(LocalDate date, LocalTime checkIn, LocalTime checkOut) {}
}
