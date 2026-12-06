package com.nts.hrms.repository;

import com.nts.hrms.model.LeaveRequest;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.LocalDate;

public interface LeaveRepo extends ReactiveCrudRepository<LeaveRequest, Long> {
    Flux<LeaveRequest> findByUserCodeOrderByIdDesc(String userCode);
    Flux<LeaveRequest> findAllByOrderByIdDesc();
    Flux<LeaveRequest> findByStatusOrderByIdDesc(String status);

    @Query("""
            SELECT COUNT(*) FROM leave_requests
            WHERE user_code = :userCode AND status IN ('PENDING', 'APPROVED')
              AND start_date <= :toDate AND end_date >= :fromDate
            """)
    Mono<Long> countOverlaps(String userCode, LocalDate fromDate, LocalDate toDate);
}
