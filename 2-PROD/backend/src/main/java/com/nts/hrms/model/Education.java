package com.nts.hrms.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;

/** One education certificate. The file stays on disk; only its stored name is kept here (and never sent to the browser). */
@Table("education")
@Data @Builder(toBuilder = true) @NoArgsConstructor @AllArgsConstructor
public class Education {
    @Id private Long id;
    private String userCode;
    private String qualification;
    private String institution;
    private Integer passingYear;
    private String score;
    @JsonIgnore private String filePath;
    private String status;                      // PENDING | VERIFIED | REJECTED

    @JsonProperty("hasFile") public boolean hasFile() { return filePath != null; }
}
