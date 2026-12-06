package com.nts.hrms.controller;

import com.nts.hrms.model.LeaveRequest;
import com.nts.hrms.service.LeaveService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.security.Principal;

@RestController
@RequiredArgsConstructor
public class LeaveController {
    private final LeaveService leave;

    @GetMapping("/api/leave/me")
    Mono<LeaveService.Personal> personal(Principal p) { return leave.personal(p.getName()); }

    @PostMapping("/api/leave/me")
    Mono<LeaveRequest> apply(Principal p, @RequestBody LeaveService.Application request) {
        return leave.apply(p.getName(), request);
    }

    @GetMapping("/api/admin/leave/requests")
    Flux<LeaveRequest> requests(@RequestParam(defaultValue = "PENDING") String status) { return leave.requests(status); }

    @PutMapping("/api/admin/leave/requests/{id}")
    Mono<LeaveRequest> decide(Principal p, @PathVariable long id, @RequestBody LeaveService.Decision decision) {
        return leave.decide(p.getName(), id, decision);
    }

    @GetMapping("/api/admin/leave/balances")
    Flux<LeaveService.Balance> balances() { return leave.balances(); }

    @PutMapping("/api/admin/leave/balances/{userCode}")
    Mono<LeaveService.Balance> setBalance(Principal p, @PathVariable String userCode, @RequestBody BalanceEdit edit) {
        return leave.setBalance(p.getName(), userCode, edit.remainingDays());
    }

    record BalanceEdit(Integer remainingDays) {}
}
