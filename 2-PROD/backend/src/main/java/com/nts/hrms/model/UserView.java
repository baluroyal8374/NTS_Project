package com.nts.hrms.model;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;

/** Safe projection: never exposes the password hash. mustChangePassword is left out where it is not known. */
public record UserView(String userId, String name, String role, String branch, String course,
                       String designation, BigDecimal annualCtc, String uan,
                       @JsonInclude(JsonInclude.Include.NON_NULL) Boolean mustChangePassword) {
    public static UserView of(AppUser u) { return of(u, null); }

    public static UserView of(AppUser u, Boolean mustChangePassword) {
        return new UserView(u.userCode(), u.name(), u.role(), u.branch(), u.course(), u.designation(), u.annualCtc(), u.uan(),
                mustChangePassword);
    }
}
