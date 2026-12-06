package com.nts.hrms.repository;

import com.nts.hrms.model.AppUser;
import org.springframework.data.r2dbc.repository.Modifying;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

public interface UserRepo extends ReactiveCrudRepository<AppUser, Long> {
    Mono<AppUser> findByUserCode(String userCode);
    Flux<AppUser> findByRole(String role);

    @Query("SELECT * FROM users WHERE user_code = :userCode FOR UPDATE")
    Mono<AppUser> lockAccount(String userCode);

    @Query("""
            SELECT id FROM users
            WHERE user_code = :userCode AND role IN ('EMPLOYEE', 'INTERN')
            FOR UPDATE
            """)
    Mono<Long> lockStaffProfile(String userCode);

    @Query("""
            SELECT f.user_id FROM fresher_declarations f JOIN users u ON f.user_id = u.id
            WHERE u.user_code = :userCode
            """)
    Mono<Long> findFresherDeclaration(String userCode);

    @Modifying
    @Query("INSERT INTO fresher_declarations (user_id) VALUES (:userId)")
    Mono<Integer> declareFresher(Long userId);

    @Query("""
            SELECT u.user_code FROM fresher_declarations f JOIN users u ON f.user_id = u.id
            WHERE u.role IN ('EMPLOYEE', 'INTERN')
            ORDER BY u.user_code
            """)
    Flux<String> findFresherUserCodes();
}
