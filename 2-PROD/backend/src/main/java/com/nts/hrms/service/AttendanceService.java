package com.nts.hrms.service;

import com.nts.hrms.model.AppUser;
import com.nts.hrms.model.Attendance;
import com.nts.hrms.model.MarkReq;
import com.nts.hrms.repository.AttendanceRepo;
import com.nts.hrms.repository.UserRepo;
import com.nts.hrms.util.AppTime;
import com.nts.hrms.util.WorkDays;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AttendanceService {
    private final AttendanceRepo repo;
    private final UserRepo users;
    private final AuditService audit;

    @Transactional
    public Mono<Attendance> checkIn(String userCode) {
        LocalDate d = LocalDate.now(AppTime.IST);
        LocalTime t = LocalTime.now(AppTime.IST).truncatedTo(ChronoUnit.SECONDS);
        return lockAccount(userCode).flatMap(u -> repo.findByUserCodeAndAttDate(u.userCode(), d)
                .defaultIfEmpty(new Attendance(null, u.userCode(), d, "P", null, null))
                .flatMap(row -> {
                    if (WorkDays.isApprovedLeave(row.status())) return Mono.error(approvedLeave());
                    return row.checkIn() != null ? Mono.just(row) : repo.save(row.withStatus("P").withIn(t));
                }));
    }

    @Transactional
    public Mono<Attendance> checkOut(String userCode) {
        LocalDate d = LocalDate.now(AppTime.IST);
        LocalTime t = LocalTime.now(AppTime.IST).truncatedTo(ChronoUnit.SECONDS);
        return lockAccount(userCode).flatMap(u -> repo.findByUserCodeAndAttDate(u.userCode(), d)
                .switchIfEmpty(Mono.error(checkInFirst()))
                .flatMap(row -> {
                    if (WorkDays.isApprovedLeave(row.status())) return Mono.error(approvedLeave());
                    return row.checkIn() == null ? Mono.error(checkInFirst()) : repo.save(row.withOut(t));
                }));
    }

    public Flux<Attendance> mine(String userCode, String month) {
        YearMonth ym = YearMonth.parse(month);
        return repo.findByUserCodeAndAttDateBetween(userCode, ym.atDay(1), ym.atEndOfMonth());
    }

    public Flux<Attendance> byDate(LocalDate date) { return repo.findByAttDate(date); }

    @Transactional
    public Mono<Attendance> mark(String actor, MarkReq request) {
        if (request.userCode() == null || request.date() == null || request.status() == null
                || !Set.of("P", "L", "A").contains(request.status())) {
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a person, date, and P, L or A status"));
        }
        return lockAccount(request.userCode()).flatMap(u -> repo.findByUserCodeAndAttDate(u.userCode(), request.date())
                .defaultIfEmpty(new Attendance(null, u.userCode(), request.date(), request.status(), null, null))
                .flatMap(previous -> {
                    if (WorkDays.isApprovedLeave(previous.status())) return Mono.error(approvedLeave());
                    if (previous.id() != null && previous.status().equals(request.status())) return Mono.just(previous);
                    return repo.save(previous.withStatus(request.status())).flatMap(saved ->
                            audit.record(actor, "ATTENDANCE_CHANGED", saved.userCode(),
                                    saved.attDate() + " · " + (previous.id() == null ? "Unmarked" : previous.status())
                                            + " → " + saved.status()).thenReturn(saved));
                }));
    }

    private Mono<AppUser> lockAccount(String code) {
        return users.lockAccount(code).switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found")));
    }

    private static ResponseStatusException approvedLeave() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "Attendance for a day of approved leave is managed by the leave request");
    }

    private static ResponseStatusException checkInFirst() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Check in first");
    }
}
