package com.nts.hrms.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Column;
import org.springframework.data.relational.core.mapping.Table;
import java.time.LocalDate;

/** Previous internship or job. */
@Table("experience")
@Data @Builder(toBuilder = true) @NoArgsConstructor @AllArgsConstructor
public class Experience {
    @Id private Long id;
    private String userCode;
    private String kind;                        // INTERNSHIP | JOB
    private String company;
    private String roleTitle;
    private LocalDate startDate;
    private LocalDate endDate;
    @Column("is_current") private boolean current;
    private String notes;
    @JsonIgnore private String filePath;
    private String status;                      // PENDING | VERIFIED | REJECTED

    @JsonProperty("hasFile") public boolean hasFile() { return filePath != null; }
}
