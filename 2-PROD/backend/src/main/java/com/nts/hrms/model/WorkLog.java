package com.nts.hrms.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** One line of the daily work log. */
@Table("work_logs")
@Data @Builder(toBuilder = true) @NoArgsConstructor @AllArgsConstructor
public class WorkLog {
    @Id private Long id;
    private String userCode;
    private LocalDate logDate;
    private String task;
    private BigDecimal hours;
    private String status;                      // DONE | IN_PROGRESS | BLOCKED
    private LocalDateTime inProgressAt;          // IST, first time the entry was set In progress
    private LocalDateTime completedAt;           // IST
}
