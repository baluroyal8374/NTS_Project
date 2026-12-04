package com.nts.hrms.model;

import lombok.Builder;
import lombok.Value;

/** One line of the HR verification queue (a certificate or an experience letter). */
@Value @Builder
public class DocRow {
    String type;            // "education" | "experience"  (also used in the URLs)
    Long id;
    String userCode;
    String title;           // document name: "UG", "10th", "Internship · Developer"
    String place;           // college / school / company
    String detail;
    String status;
    boolean hasFile;

    public static DocRow fromEdu(Education e) {
        return DocRow.builder().type("education").id(e.getId()).userCode(e.getUserCode())
                .title(e.getQualification()).place(e.getInstitution())
                .detail(e.getPassingYear() + (e.getScore() == null ? "" : " · " + e.getScore()))
                .status(e.getStatus()).hasFile(e.hasFile()).build();
    }

    public static DocRow fromExp(Experience x) {
        return DocRow.builder().type("experience").id(x.getId()).userCode(x.getUserCode())
                .title(("INTERNSHIP".equals(x.getKind()) ? "Internship" : "Job") + " · " + x.getRoleTitle()).place(x.getCompany())
                .detail(x.getStartDate() + " to " + (x.isCurrent() ? "present" : x.getEndDate()))
                .status(x.getStatus()).hasFile(x.hasFile()).build();
    }
}
