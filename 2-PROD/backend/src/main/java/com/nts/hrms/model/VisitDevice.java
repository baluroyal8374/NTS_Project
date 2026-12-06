package com.nts.hrms.model;

import java.util.Locale;

public enum VisitDevice {
    MOBILE, LAPTOP_DESKTOP, TABLET, UNKNOWN;

    public static VisitDevice fromBrowser(String userAgent, String mobileHint, String platformHint,
                                          boolean desktopIpadHint) {
        String agent = userAgent == null ? "" : userAgent.toLowerCase(Locale.ROOT);
        boolean macintosh = agent.contains("macintosh");

        if (agent.contains("ipad") || agent.contains("tablet") || agent.contains("silk/")
                || agent.contains("kindle") || (macintosh && (desktopIpadHint || agent.contains("mobile/")))) {
            return TABLET;
        }
        if ("?1".equals(mobileHint) || agent.contains("mobi") || agent.contains("iphone")
                || agent.contains("ipod") || agent.contains("windows phone") || agent.contains("blackberry")) {
            return MOBILE;
        }
        if (agent.contains("android") || "\"Android\"".equalsIgnoreCase(platformHint)) {
            return TABLET;
        }
        if (macintosh || agent.contains("windows nt") || agent.contains("x11") || agent.contains("cros")
                || agent.contains("linux") || "\"Windows\"".equalsIgnoreCase(platformHint)
                || "\"macOS\"".equalsIgnoreCase(platformHint) || "\"Linux\"".equalsIgnoreCase(platformHint)
                || "\"Chrome OS\"".equalsIgnoreCase(platformHint)) {
            return LAPTOP_DESKTOP;
        }
        return UNKNOWN;
    }
}
