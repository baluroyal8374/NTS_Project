package com.nts.hrms.service;

import com.nts.hrms.model.AppUser;
import com.nts.hrms.model.Payslip;
import com.nts.hrms.repository.AttendanceRepo;
import com.nts.hrms.repository.PayslipRepo;
import com.nts.hrms.repository.UserRepo;
import com.nts.hrms.util.AppTime;
import com.nts.hrms.util.WorkDays;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.reactive.TransactionalOperator;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class PayrollService {
    private final UserRepo users;
    private final AttendanceRepo att;
    private final PayslipRepo slips;
    private final SalaryCalculator calc;
    private final TransactionalOperator transactions;
    private final AuditService audit;

    @Scheduled(cron = "0 55 23 L * *", zone = "Asia/Kolkata")
    void monthEnd() {
        run(YearMonth.now(AppTime.IST), false, "SYSTEM").subscribe(
                count -> log.info("Month-end payroll generated {} payslips", count),
                error -> log.error("Month-end payroll failed", error));
    }

    public Flux<Payslip> mine(String userCode) { return slips.findByUserCodeOrderByPayMonthDesc(userCode); }
    public Flux<Payslip> byMonth(String month) { return slips.findByPayMonth(month); }

    public Mono<Long> run(YearMonth month, boolean force, String actor) {
        return users.findByRole("EMPLOYEE").map(AppUser::userCode).collectList()
                .flatMapMany(Flux::fromIterable)
                .concatMap(code -> transactions.transactional(users.lockAccount(code)
                        .flatMap(u -> generate(u, month, force, null, actor))))
                .count();
    }

    /** Recalculates payslips that already exist. Runs within the caller's transaction, which holds the lock for this person. */
    public Mono<Void> refreshExisting(AppUser user, List<YearMonth> months, String actor, String reason) {
        return Flux.fromIterable(months).concatMap(month -> generate(user, month, true, reason, actor)).then();
    }

    /** With a refresh reason, only a payslip that already exists is recalculated. */
    private Mono<Payslip> generate(AppUser u, YearMonth month, boolean force, String refreshReason, String actor) {
        if (!"EMPLOYEE".equals(u.role()) || u.annualCtc() == null) return Mono.empty();
        String m = month.toString();
        return slips.findByUserCodeAndPayMonth(u.userCode(), m).map(Optional::of).defaultIfEmpty(Optional.empty())
                .flatMap(existing -> {
                    if (existing.isPresent() && !force || existing.isEmpty() && refreshReason != null) return Mono.empty();
                    return att.findByUserCodeAndAttDateBetween(u.userCode(), month.atDay(1), month.atEndOfMonth())
                            .collectList().flatMap(rows -> {
                                int workDays = (int) WorkDays.between(month.atDay(1), month.atEndOfMonth()).count();
                                int paid = (int) rows.stream().filter(a -> WorkDays.earnsPay(a.attDate(), a.status())).count();
                                double fraction = (double) paid / workDays;
                                var b = calc.compute(u.annualCtc().doubleValue(), u.branch(), month.getMonthValue());
                                long basic = Math.round(b.basic() * fraction), hra = Math.round(b.hra() * fraction);
                                long special = Math.round(b.special() * fraction), gross = basic + hra + special;
                                long pf = Math.round(calc.employeePf(basic));
                                long pt = Math.round(calc.pt(u.branch(), gross, month.getMonthValue()));
                                long tds = Math.min(Math.round(b.tds()), Math.max(0, gross - pf - pt));
                                int loss = workDays - paid;
                                long unpaidLeave = rows.stream().filter(a -> WorkDays.isWorkingDay(a.attDate())
                                        && WorkDays.UNPAID_LEAVE.equals(a.status())).count();
                                var payslip = new Payslip(existing.map(Payslip::id).orElse(null), u.userCode(), m, workDays, paid, loss,
                                        bd(basic), bd(hra), bd(special), bd(gross), bd(pf), bd(pt), bd(tds), bd(gross - pf - pt - tds),
                                        u.annualCtc(), LocalDateTime.now(AppTime.IST));
                                String action = existing.isPresent() ? "PAYSLIP_REGENERATED" : "PAYSLIP_GENERATED";
                                String detail = m + " · " + paid + " paid / " + loss + " loss-of-pay day(s), including "
                                        + unpaidLeave + " unpaid leave day(s)" + (refreshReason != null ? " · " + refreshReason : "");
                                return slips.save(payslip).flatMap(saved -> audit.record(actor, action, u.userCode(), detail).thenReturn(saved));
                            });
                });
    }

    private static BigDecimal bd(long v) { return BigDecimal.valueOf(v); }
}
