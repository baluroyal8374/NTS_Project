package com.nts.hrms.controller;

import com.nts.hrms.service.PasswordRecoveryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Mono;

import java.security.Principal;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class PasswordRecoveryController {
    private final PasswordRecoveryService recovery;

    @PostMapping("/api/auth/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    Mono<Map<String, String>> request(@RequestBody PasswordRecoveryService.Start input) { return recovery.request(input); }

    @PostMapping("/api/auth/reset-password")
    Mono<Map<String, String>> finish(@RequestBody PasswordRecoveryService.Finish input) { return recovery.finish(input); }

    @GetMapping("/api/me/recovery-email")
    Mono<PasswordRecoveryService.Address> readOwn(Principal p) { return recovery.address(p.getName(), p.getName()); }

    @PutMapping("/api/me/recovery-email")
    Mono<PasswordRecoveryService.Address> setOwn(Principal p, @RequestBody PasswordRecoveryService.OwnAddress input) {
        return recovery.setOwnAddress(p.getName(), input);
    }

    @GetMapping("/api/admin/recovery-email/{userCode}")
    Mono<PasswordRecoveryService.Address> readAddress(Principal p, @PathVariable String userCode) {
        return recovery.address(p.getName(), userCode);
    }

    @PutMapping("/api/admin/recovery-email/{userCode}")
    Mono<PasswordRecoveryService.Address> setAddress(Principal p, @PathVariable String userCode,
                                                     @RequestBody PasswordRecoveryService.Address email) {
        return recovery.setAddress(p.getName(), userCode, email);
    }
}
