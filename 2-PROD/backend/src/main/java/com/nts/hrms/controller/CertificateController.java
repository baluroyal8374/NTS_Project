package com.nts.hrms.controller;

import com.nts.hrms.service.CertificateService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.security.Principal;

@RestController
@RequiredArgsConstructor
public class CertificateController {
    private final CertificateService certificates;

    @GetMapping("/api/certificates/me")
    Flux<CertificateService.View> mine(Principal p) { return certificates.mine(p.getName()); }

    @GetMapping("/api/certificates/{id}/pdf")
    Mono<ResponseEntity<byte[]>> minePdf(Principal p, @PathVariable long id) {
        return response(certificates.pdf(p.getName(), id, false), id);
    }

    @GetMapping("/api/admin/certificates")
    Flux<CertificateService.View> all() { return certificates.all(); }

    @PostMapping("/api/admin/certificates")
    Mono<CertificateService.View> issue(Principal p, @RequestBody CertificateService.Issue input) {
        return certificates.issue(p.getName(), input);
    }

    @GetMapping("/api/admin/certificates/{id}/pdf")
    Mono<ResponseEntity<byte[]>> adminPdf(@PathVariable long id) {
        return response(certificates.pdf("", id, true), id);
    }

    @GetMapping("/api/public/certificates/{code}")
    Mono<ResponseEntity<CertificateService.Verification>> verify(@PathVariable String code) {
        return certificates.verify(code).map(data -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(data));
    }

    private Mono<ResponseEntity<byte[]>> response(Mono<byte[]> pdf, long id) {
        return pdf.map(data -> ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"NTS-certificate-" + id + ".pdf\"")
                .body(data));
    }
}
