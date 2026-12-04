package com.nts.hrms.controller;

import com.nts.hrms.model.*;
import com.nts.hrms.service.ProfileService;
import com.nts.hrms.util.FormData;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import java.security.Principal;
import java.util.List;
import java.util.Map;

/**
 * /api/profile/**        any signed-in user, always their OWN data (the user id comes from the JWT).
 * /api/admin/profile/**  HR only (already enforced by SecurityConfig for /api/admin/**).
 */
@RestController
@RequiredArgsConstructor
public class ProfileController {
    private final ProfileService svc;

    private static String role(Principal p) {
        return p instanceof Authentication a
                ? a.getAuthorities().stream().map(g -> g.getAuthority()).filter(x -> x.startsWith("ROLE_"))
                    .map(x -> x.substring(5)).findFirst().orElse("")
                : "";
    }

    @GetMapping("/api/profile/me")
    Mono<ProfileBundle> me(Principal p, @RequestParam(required = false) String month) {
        return svc.bundle(p.getName(), role(p), month);
    }

    /** One save for all new education and experience rows (up to 10 + 10, each with an optional file). */
    @PostMapping(value = "/api/profile/background", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    Mono<Map<String, Integer>> saveBackground(Principal p, ServerWebExchange ex) {
        return ex.getMultipartData().flatMap(m -> svc.saveBackground(p.getName(), role(p), new FormData(m)));
    }

    @DeleteMapping("/api/profile/education/{id}")
    Mono<Map<String, String>> deleteEducation(Principal p, @PathVariable Long id) { return svc.deleteEducation(p.getName(), id); }

    @DeleteMapping("/api/profile/experience/{id}")
    Mono<Map<String, String>> deleteExperience(Principal p, @PathVariable Long id) { return svc.deleteExperience(p.getName(), id); }

    /** Attach (or replace) the file of a saved row, e.g. a certificate that was saved without one. */
    @PostMapping(value = "/api/profile/{type}/{id}/file", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    Mono<Map<String, String>> attachFile(Principal p, @PathVariable String type, @PathVariable Long id, ServerWebExchange ex) {
        return ex.getMultipartData().flatMap(m -> svc.attachFile(p.getName(), role(p), type, id, new FormData(m).file("file")));
    }

    @PostMapping("/api/profile/work-logs")
    Mono<WorkLog> addLog(Principal p, @RequestBody WorkLogReq r) { return svc.addLog(p.getName(), r); }

    @PutMapping("/api/profile/work-logs/{id}/status")
    Mono<WorkLog> updateLogStatus(Principal p, @PathVariable Long id, @RequestBody StatusReq r) {
        return svc.updateLogStatus(p.getName(), id, r);
    }

    @DeleteMapping("/api/profile/work-logs/{id}")
    Mono<Map<String, String>> deleteLog(Principal p, @PathVariable Long id) { return svc.deleteLog(p.getName(), id); }

    @PutMapping("/api/profile/sheet")
    Mono<Map<String, String>> sheet(Principal p, @RequestBody SheetReq r) { return svc.saveSheet(p.getName(), r); }

    @GetMapping("/api/profile/file/{type}/{id}")
    Mono<ResponseEntity<Resource>> file(Principal p, @PathVariable String type, @PathVariable Long id) {
        return svc.file(p.getName(), role(p), type, id);
    }

    // ---------- HR ----------
    @GetMapping("/api/admin/profile/documents")
    Flux<DocRow> documents(@RequestParam(defaultValue = "PENDING") String status) { return svc.documents(status); }

    @GetMapping("/api/admin/profile/freshers")
    Mono<List<String>> fresherUserCodes() { return svc.fresherUserCodes().collectList(); }

    @GetMapping("/api/admin/profile/{userCode}")
    Mono<ProfileBundle> userProfile(@PathVariable String userCode, @RequestParam(required = false) String month) {
        return svc.bundle(userCode.trim().toUpperCase(), "", month);
    }

    @DeleteMapping("/api/admin/profile/{type}/{id}")
    Mono<Map<String, String>> adminDelete(@PathVariable String type, @PathVariable Long id) { return svc.adminDelete(type, id); }

    @GetMapping("/api/admin/profile/work-logs")
    Flux<WorkLog> adminLogs(@RequestParam(required = false) String month, @RequestParam(required = false) String userCode) {
        return svc.adminLogs(month, userCode);
    }

    @PostMapping("/api/admin/profile/work-logs")
    Mono<WorkLog> adminAddLog(@RequestBody AdminLogReq r) { return svc.adminAddLog(r); }

    @DeleteMapping("/api/admin/profile/work-logs/{id}")
    Mono<Map<String, String>> adminDeleteLog(@PathVariable Long id) { return svc.adminDeleteLog(id); }

    @PutMapping("/api/admin/profile/{type}/{id}/status")
    Mono<DocRow> setStatus(@PathVariable String type, @PathVariable Long id, @RequestBody StatusReq r) {
        return svc.setStatus(type, id, r.status());
    }
}
