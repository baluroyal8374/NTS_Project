package com.nts.hrms.repository;

import com.nts.hrms.model.Experience;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

public interface ExperienceRepo extends ReactiveCrudRepository<Experience, Long> {
    Flux<Experience> findByUserCodeOrderByStartDateDesc(String userCode);
    Mono<Experience> findByIdAndUserCode(Long id, String userCode);
    Flux<Experience> findByStatus(String status);
    Mono<Long> countByUserCode(String userCode);
}
