package com.nts.hrms.model;

import java.math.BigDecimal;
import java.time.LocalDate;

/** HR adds a work-log entry for someone. */
public record AdminLogReq(String userCode, LocalDate logDate, String task, BigDecimal hours, String status) {}
