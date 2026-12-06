package com.nts.hrms.repository;

import com.nts.hrms.model.IssuedCertificate;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.LocalDate;

public interface CertificateRepo extends ReactiveCrudRepository<IssuedCertificate, Long> {
    Flux<IssuedCertificate> findByUserCodeOrderByIdDesc(String userCode);
    Flux<IssuedCertificate> findAllByOrderByIdDesc();
    Mono<IssuedCertificate> findByVerificationCode(String code);
    Mono<IssuedCertificate> findByUserCodeAndCertificateTypeAndProgrammeAndStartDateAndEndDate(
            String userCode, String certificateType, String programme, LocalDate startDate, LocalDate endDate);
}
