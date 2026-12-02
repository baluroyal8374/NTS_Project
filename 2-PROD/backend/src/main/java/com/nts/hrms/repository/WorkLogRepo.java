package com.nts.hrms.repository;

import com.nts.hrms.model.WorkLog;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import java.time.LocalDate;

public interface WorkLogRepo extends ReactiveCrudRepository<WorkLog, Long> {
    Flux<WorkLog> findByUserCodeAndLogDateBetweenOrderByLogDateDesc(String userCode, LocalDate from, LocalDate to);
    Mono<WorkLog> findByIdAndUserCode(Long id, String userCode);
}
