package com.nts.hrms.util;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.stream.Stream;

public final class WorkDays {
    public static final String PAID_LEAVE = "V";
    public static final String UNPAID_LEAVE = "U";

    private WorkDays() {}

    public static Stream<LocalDate> between(LocalDate start, LocalDate end) {
        return start.datesUntil(end.plusDays(1)).filter(WorkDays::isWorkingDay);
    }

    public static boolean isWorkingDay(LocalDate date) {
        return date.getDayOfWeek() != DayOfWeek.SUNDAY;
    }

    public static boolean isApprovedLeave(String status) {
        return PAID_LEAVE.equals(status) || UNPAID_LEAVE.equals(status);
    }

    public static boolean earnsPay(LocalDate date, String status) {
        return isWorkingDay(date)
                && ("P".equals(status) || "L".equals(status) || PAID_LEAVE.equals(status));
    }
}
