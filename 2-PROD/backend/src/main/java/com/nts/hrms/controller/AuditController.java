package com.nts.hrms.controller;

import com.nts.hrms.service.AuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequiredArgsConstructor
public class AuditController {
    private final AuditService audit;

    @GetMapping("/api/admin/audit")
    Mono<ResponseEntity<AuditService.Page>> page(@RequestParam(required = false) Long before) {
        return audit.page(before).map(page -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(page));
    }
}
