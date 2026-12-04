package com.nts.hrms.repository;

import com.nts.hrms.model.Education;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

public interface EducationRepo extends ReactiveCrudRepository<Education, Long> {
    Flux<Education> findByUserCodeOrderByPassingYearDesc(String userCode);
    Mono<Education> findByIdAndUserCode(Long id, String userCode);
    Flux<Education> findByStatus(String status);
    Mono<Long> countByUserCode(String userCode);
}
