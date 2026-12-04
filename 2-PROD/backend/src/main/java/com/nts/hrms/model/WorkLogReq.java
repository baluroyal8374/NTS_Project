package com.nts.hrms.model;

import java.math.BigDecimal;
import java.time.LocalDate;

public record WorkLogReq(LocalDate logDate, String task, BigDecimal hours, String status) {}
