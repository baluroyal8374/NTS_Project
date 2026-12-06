package com.nts.hrms.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Table("leave_requests")
public record LeaveRequest(@Id Long id, String userCode, String leaveType, LocalDate startDate, LocalDate endDate,
                           int workDays, String reason, String status, LocalDateTime requestedAt,
                           String reviewedBy, LocalDateTime reviewedAt, String reviewNote) {
    public LeaveRequest reviewed(String status, String actor, LocalDateTime at, String note) {
        return new LeaveRequest(id, userCode, leaveType, startDate, endDate, workDays, reason, status,
                requestedAt, actor, at, note);
    }
}
