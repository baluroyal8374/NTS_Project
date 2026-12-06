package com.nts.hrms.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;

import java.time.LocalDate;

@Table("issued_certificates")
public record IssuedCertificate(@Id Long id, String userCode, String recipientName, String certificateType,
                                String programme, LocalDate startDate, LocalDate endDate, LocalDate issuedDate,
                                String issuedBy, String verificationCode) {}
