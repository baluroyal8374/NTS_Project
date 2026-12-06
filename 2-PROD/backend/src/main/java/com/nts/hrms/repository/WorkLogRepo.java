package com.nts.hrms.repository;

import com.nts.hrms.model.WorkLog;
import org.springframework.data.r2dbc.repository.Modifying;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import java.time.LocalDate;
import java.time.LocalDateTime;

public interface WorkLogRepo extends ReactiveCrudRepository<WorkLog, Long> {
    @Query("SELECT * FROM work_logs WHERE id = :id FOR UPDATE")
    Mono<WorkLog> lockById(Long id);

    Flux<WorkLog> findByUserCodeAndLogDateBetweenOrderByLogDateDesc(String userCode, LocalDate from, LocalDate to);
    Mono<WorkLog> findByIdAndUserCode(Long id, String userCode);
    Flux<WorkLog> findByUserCodeAndLogDate(String userCode, LocalDate logDate);

    @Modifying
    @Query("""
            UPDATE work_logs
            SET in_progress_at = CASE WHEN :status = 'IN_PROGRESS'
                    THEN COALESCE(in_progress_at, :changedAt) ELSE in_progress_at END,
                completed_at = CASE WHEN :status = 'DONE'
                    THEN COALESCE(completed_at, :changedAt) ELSE completed_at END,
                status = :status
            WHERE id = :id AND user_code = :userCode AND status <> 'DONE' AND status <> :status
            """)
    Mono<Integer> updateOpenStatus(Long id, String userCode, String status, LocalDateTime changedAt);

    Flux<WorkLog> findByLogDateBetweenOrderByLogDateDesc(LocalDate from, LocalDate to);
}
