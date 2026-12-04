package com.nts.hrms.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;

/** Optional Google Sheet link per user. Only the link is stored; the portal never reads the sheet. */
@Table("sheet_links")
@Data @Builder(toBuilder = true) @NoArgsConstructor @AllArgsConstructor
public class SheetLink {
    @Id private Long id;
    private String userCode;
    private String url;
}
