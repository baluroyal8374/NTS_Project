package com.nts.hrms.controller;

import lombok.RequiredArgsConstructor;
import com.nts.hrms.model.Attendance;
import com.nts.hrms.model.MarkReq;
import com.nts.hrms.service.AttendanceService;
import com.nts.hrms.service.MissedAttendanceService;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import java.security.Principal;
import java.time.LocalDate;

@RestController
@RequiredArgsConstructor
public class AttendanceController {
    private final AttendanceService svc;
    private final MissedAttendanceService missed;

    @PostMapping("/api/attendance/check-in")
    Mono<Attendance> checkIn(Principal p) { return svc.checkIn(p.getName()); }

    @PostMapping("/api/attendance/check-out")
    Mono<Attendance> checkOut(Principal p) { return svc.checkOut(p.getName()); }

    @GetMapping("/api/attendance/me")
    Flux<Attendance> mine(Principal p, @RequestParam String month) { return svc.mine(p.getName(), month); }

    @GetMapping("/api/attendance/missed")
    Flux<MissedAttendanceService.MissedDay> missed(Principal p) { return missed.open(p.getName()); }

    @PostMapping("/api/attendance/missed")
    Mono<Attendance> fillMissed(Principal p, @RequestBody MissedAttendanceService.Times r) { return missed.fill(p.getName(), r); }

    @GetMapping("/api/admin/attendance")
    Flux<Attendance> byDate(@RequestParam LocalDate date) { return svc.byDate(date); }

    @PutMapping("/api/admin/attendance")
    Mono<Attendance> mark(Principal p, @RequestBody MarkReq r) { return svc.mark(p.getName(), r); }
}
