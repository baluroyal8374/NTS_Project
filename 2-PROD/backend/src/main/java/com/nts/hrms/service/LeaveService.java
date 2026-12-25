package com.nts.hrms.service;

import com.nts.hrms.model.AppUser;
import com.nts.hrms.model.Attendance;
import com.nts.hrms.model.LeaveRequest;
import com.nts.hrms.repository.AttendanceRepo;
import com.nts.hrms.repository.LeaveRepo;
import com.nts.hrms.repository.UserRepo;
import com.nts.hrms.util.AppTime;
import com.nts.hrms.util.WorkDays;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class LeaveService {
    private final LeaveRepo leave;
    private final AttendanceRepo attendance;
    private final UserRepo users;
    private final DatabaseClient db;
    private final PayrollService payroll;
    private final AuditService audit;

    public Mono<Personal> personal(String user) {
        return Mono.zip(balance(user), leave.findByUserCodeOrderByIdDesc(user).collectList(), Personal::new);
    }

    public Flux<LeaveRequest> requests(String status) {
        if ("ALL".equals(status)) return leave.findAllByOrderByIdDesc();
        if (!Set.of("PENDING", "APPROVED", "REJECTED").contains(status))
            return Flux.error(bad("Invalid leave status"));
        return leave.findByStatusOrderByIdDesc(status);
    }

    public Flux<Balance> balances() {
        return db.sql("""
                SELECT u.user_code, u.name, u.role, COALESCE(b.remaining_days, 0) AS remaining_days
                FROM users u LEFT JOIN leave_balances b ON b.user_code = u.user_code
                WHERE u.role IN ('EMPLOYEE', 'INTERN') ORDER BY u.user_code
                """).map((r, m) -> new Balance(r.get("user_code", String.class), r.get("name", String.class),
                        r.get("role", String.class), r.get("remaining_days", Integer.class))).all();
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mono<Balance> setBalance(String actor, String user, Integer days) {
        if (days == null || days < 0) return Mono.error(bad("Paid leave balance must be zero or more whole days"));
        return lockStaff(user).flatMap(u -> balance(u.userCode()).flatMap(previous -> {
            Balance result = new Balance(u.userCode(), u.name(), u.role(), days);
            if (previous.equals(days)) return Mono.just(result);
            return db.sql("""
                    INSERT INTO leave_balances (user_code, remaining_days) VALUES (:user, :days)
                    ON DUPLICATE KEY UPDATE remaining_days = :days
                    """).bind("user", u.userCode()).bind("days", days).then()
                    .then(audit.record(actor, "LEAVE_BALANCE_CHANGED", u.userCode(), previous + " → " + days + " paid days"))
                    .thenReturn(result);
        }));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mono<LeaveRequest> apply(String user, Application request) {
        String type = normalize(request.leaveType());
        if (!Set.of("PAID", "UNPAID").contains(type)) return Mono.error(bad("Choose paid or unpaid leave"));
        LocalDate start = request.startDate();
        LocalDate end = request.endDate();
        if (start == null || end == null || end.isBefore(start) || start.getYear() < 1000 || end.getYear() > 9999
                || ChronoUnit.DAYS.between(start, end) > 365)
            return Mono.error(bad("Choose a date range of up to 366 calendar days"));
        List<LocalDate> days = WorkDays.between(start, end).toList();
        if (days.isEmpty()) return Mono.error(bad("Choose at least one working day"));
        String reason = note(request.reason());
        return lockStaff(user).flatMap(u -> leave.countOverlaps(u.userCode(), days.getFirst(), days.getLast())
                .flatMap(overlap -> {
                    if (overlap != 0) return Mono.error(conflict("You already have pending or approved leave for these dates"));
                    return leave.save(new LeaveRequest(null, u.userCode(), type, start, end, days.size(), reason,
                            "PENDING", now(), null, null, null));
                }));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mono<LeaveRequest> decide(String actor, long id, Decision decision) {
        String status = normalize(decision.status());
        if (!Set.of("APPROVED", "REJECTED").contains(status)) return Mono.error(bad("Choose approve or reject"));
        String note = note(decision.note());
        return find(id).flatMap(first -> lockStaff(first.userCode()).flatMap(u -> find(id).flatMap(r -> {
            if (status.equals(r.status())) return Mono.just(r);
            if (!"PENDING".equals(r.status())) return Mono.error(conflict("This request has already been reviewed"));
            Mono<Void> apply = "APPROVED".equals(status) ? applyApproval(u, r, actor) : Mono.empty();
            return apply.then(leave.save(r.reviewed(status, actor, now(), note)))
                    .flatMap(saved -> audit.record(actor, "LEAVE_" + status, r.userCode(),
                            "Request #" + id + " · " + r.leaveType() + " · " + r.startDate() + " to " + r.endDate()
                                    + " · " + r.workDays() + " working day(s)").thenReturn(saved));
        })));
    }

    private Mono<Void> applyApproval(AppUser user, LeaveRequest request, String actor) {
        List<LocalDate> days = WorkDays.between(request.startDate(), request.endDate()).toList();
        boolean paid = "PAID".equals(request.leaveType());
        String status = paid ? WorkDays.PAID_LEAVE : WorkDays.UNPAID_LEAVE;
        return (paid ? debit(user.userCode(), days.size()) : Mono.<Void>empty())
                .thenMany(Flux.fromIterable(days).concatMap(day -> attendance.findByUserCodeAndAttDate(user.userCode(), day)
                        .defaultIfEmpty(new Attendance(null, user.userCode(), day, status, null, null))
                        .flatMap(row -> {
                            if ("P".equals(row.status()) || row.checkIn() != null || row.checkOut() != null)
                                return Mono.error(conflict("Attendance already exists for a worked day on " + day));
                            if (row.id() != null && WorkDays.isApprovedLeave(row.status()))
                                return Mono.error(conflict("Approved leave already exists on " + day));
                            return attendance.save(row.withStatus(status));
                        })))
                .then(payroll.refreshExisting(user, days.stream().map(YearMonth::from).distinct().toList(), actor, "Approved leave"));
    }

    private Mono<Void> debit(String user, int days) {
        return db.sql("""
                UPDATE leave_balances SET remaining_days = remaining_days - :days
                WHERE user_code = :user AND remaining_days >= :days
                """).bind("user", user).bind("days", days).fetch().rowsUpdated().flatMap(updated ->
                updated == 1 ? Mono.empty() : Mono.error(conflict("This person has insufficient paid leave balance")));
    }

    private Mono<Integer> balance(String user) {
        return db.sql("SELECT remaining_days FROM leave_balances WHERE user_code = :user")
                .bind("user", user).map((r, m) -> r.get("remaining_days", Integer.class)).one().defaultIfEmpty(0);
    }

    private Mono<AppUser> lockStaff(String user) {
        return users.lockAccount(normalize(user)).filter(u -> Set.of("EMPLOYEE", "INTERN").contains(u.role()))
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "Employee or intern not found")));
    }

    private Mono<LeaveRequest> find(long id) {
        return leave.findById(id).switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "Leave request not found")));
    }

    private static String normalize(String text) {
        return text == null ? "" : text.trim().toUpperCase(Locale.ROOT);
    }

    private static String note(String value) {
        if (value == null || value.isBlank()) return null;
        if (value.trim().length() > 500) throw bad("Notes can have up to 500 characters");
        return value.trim();
    }

    private static LocalDateTime now() { return LocalDateTime.now(AppTime.IST).withNano(0); }
    private static ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT, message); }

    public record Application(String leaveType, LocalDate startDate, LocalDate endDate, String reason) {}
    public record Decision(String status, String note) {}
    public record Personal(int remainingDays, List<LeaveRequest> requests) {}
    public record Balance(String userCode, String name, String role, int remainingDays) {}
}
