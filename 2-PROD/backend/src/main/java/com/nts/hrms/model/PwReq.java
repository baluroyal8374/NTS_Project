package com.nts.hrms.model;

/** recoveryEmail is optional; when it is missing the stored address is left alone. */
public record PwReq(String oldPassword, String newPassword, String recoveryEmail) {}
