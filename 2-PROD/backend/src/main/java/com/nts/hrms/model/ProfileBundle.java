package com.nts.hrms.model;

import lombok.Builder;
import lombok.Value;
import java.util.List;

/** Everything the "My profile" page needs in one call. */
@Value @Builder
public class ProfileBundle {
    String role;
    List<Education> education;
    List<Experience> experience;
    boolean fresher;
    List<WorkLog> logs;
    String sheet;
    int logWindowDays;      // employees may add/delete work-log entries this many days back
}
