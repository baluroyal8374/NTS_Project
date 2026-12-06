package com.nts.hrms.service;

import com.nts.hrms.model.IssuedCertificate;
import com.nts.hrms.repository.CertificateRepo;
import com.nts.hrms.repository.UserRepo;
import com.nts.hrms.util.AppTime;
import com.nts.hrms.util.CertificatePdf;
import com.nts.hrms.util.SecureCodes;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.time.LocalDate;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class CertificateService {
    private final CertificateRepo certificates;
    private final UserRepo users;
    private final AuditService audit;
    private final PortalLinks links;

    public Flux<View> mine(String user) { return certificates.findByUserCodeOrderByIdDesc(user).map(this::view); }
    public Flux<View> all() { return certificates.findAllByOrderByIdDesc().map(this::view); }

    @Transactional
    public Mono<View> issue(String actor, Issue input) {
        String user = input.userCode() == null ? "" : input.userCode().trim().toUpperCase(Locale.ROOT);
        String type = input.certificateType() == null ? "" : input.certificateType().trim().toUpperCase(Locale.ROOT);
        String programme = input.programme() == null ? "" : input.programme().trim();
        LocalDate start = input.startDate(), end = input.endDate();
        if (!Set.of("INTERNSHIP", "COMPLETION").contains(type) || programme.isEmpty() || programme.length() > 120
                || start == null || end == null || end.isBefore(start) || start.getYear() < 1000 || end.getYear() > 9999)
            return Mono.error(bad("Choose a certificate type, programme, and valid start and end dates"));
        return users.lockAccount(user).filter(u -> Set.of("STUDENT", "INTERN").contains(u.role()))
                .switchIfEmpty(Mono.error(bad("Choose a student or intern")))
                .flatMap(u -> {
                    if ("INTERNSHIP".equals(type) && !"INTERN".equals(u.role()))
                        return Mono.error(bad("Internship certificates require an intern account"));
                    return certificates.findByUserCodeAndCertificateTypeAndProgrammeAndStartDateAndEndDate(
                                    u.userCode(), type, programme, start, end)
                            .switchIfEmpty(Mono.defer(() -> certificates.save(new IssuedCertificate(null, u.userCode(),
                                            u.name(), type, programme, start, end, LocalDate.now(AppTime.IST),
                                            actor, SecureCodes.generate()))
                                    .flatMap(saved -> audit.record(actor, "CERTIFICATE_ISSUED", u.userCode(),
                                            number(saved.id()) + " · " + type + " · " + programme).thenReturn(saved))));
                }).map(this::view);
    }

    public Mono<Verification> verify(String code) {
        if (!SecureCodes.valid(code)) return Mono.error(notFound());
        return certificates.findByVerificationCode(code).switchIfEmpty(Mono.error(notFound()))
                .map(c -> new Verification(number(c.id()), c.recipientName(), c.certificateType(), c.programme(),
                        c.startDate(), c.endDate(), c.issuedDate()));
    }

    public Mono<byte[]> pdf(String user, long id, boolean admin) {
        return certificates.findById(id).filter(c -> admin || c.userCode().equals(user))
                .switchIfEmpty(Mono.error(notFound()))
                .flatMap(c -> Mono.fromCallable(() -> CertificatePdf.render(number(c.id()), c.recipientName(),
                                "INTERNSHIP".equals(c.certificateType()) ? "Internship Certificate" : "Certificate of Completion",
                                c.programme(), c.startDate(), c.endDate(), c.issuedDate(), links.certificate(c.verificationCode())))
                        .subscribeOn(Schedulers.boundedElastic()));
    }

    private View view(IssuedCertificate c) {
        return new View(c.id(), number(c.id()), c.userCode(), c.recipientName(), c.certificateType(), c.programme(),
                c.startDate(), c.endDate(), c.issuedDate(), links.certificate(c.verificationCode()));
    }

    private static String number(long id) { return String.format(Locale.ROOT, "NTS-CERT-%06d", id); }
    private static ResponseStatusException notFound() { return new ResponseStatusException(HttpStatus.NOT_FOUND, "Certificate not found"); }
    private static ResponseStatusException bad(String msg) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, msg); }

    public record Issue(String userCode, String certificateType, String programme, LocalDate startDate, LocalDate endDate) {}
    public record View(long id, String certificateNumber, String userCode, String recipientName, String certificateType,
                       String programme, LocalDate startDate, LocalDate endDate, LocalDate issuedDate, String verificationUrl) {}
    public record Verification(String certificateNumber, String recipientName, String certificateType, String programme,
                               LocalDate startDate, LocalDate endDate, LocalDate issuedDate) {}
}
