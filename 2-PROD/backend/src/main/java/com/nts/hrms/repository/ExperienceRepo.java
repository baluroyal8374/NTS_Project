package com.nts.hrms.repository;

import com.nts.hrms.model.Experience;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

public interface ExperienceRepo extends ReactiveCrudRepository<Experience, Long> {
    @Query("SELECT * FROM experience WHERE id = :id FOR UPDATE")
    Mono<Experience> lockById(Long id);

    Flux<Experience> findByUserCodeOrderByStartDateDesc(String userCode);
    Mono<Experience> findByIdAndUserCode(Long id, String userCode);
    Flux<Experience> findByStatus(String status);
    Mono<Long> countByUserCode(String userCode);
}
