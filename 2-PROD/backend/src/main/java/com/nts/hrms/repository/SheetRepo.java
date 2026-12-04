package com.nts.hrms.repository;

import com.nts.hrms.model.SheetLink;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

public interface SheetRepo extends ReactiveCrudRepository<SheetLink, Long> {
    Mono<SheetLink> findByUserCode(String userCode);
}
