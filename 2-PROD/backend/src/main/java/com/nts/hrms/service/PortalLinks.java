package com.nts.hrms.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.util.Set;

@Component
public class PortalLinks {
    private final URI base;

    public PortalLinks(@Value("${app.public-url}") String url) {
        URI configured = URI.create(url.trim());
        String host = configured.getHost();
        boolean local = host != null && Set.of("localhost", "127.0.0.1", "[::1]").contains(host);
        boolean supportedScheme = "https".equals(configured.getScheme()) || (local && "http".equals(configured.getScheme()));
        if (host == null || !supportedScheme || configured.getUserInfo() != null
                || configured.getQuery() != null || configured.getFragment() != null) {
            throw new IllegalArgumentException("PORTAL_PUBLIC_URL must be the HTTPS portal URL or a local HTTP address");
        }
        base = URI.create(configured.toASCIIString().replaceAll("/+$", "") + "/");
    }

    public String certificate(String code) {
        return base.resolve("verify-certificate.html?code=" + code).toASCIIString();
    }

    public String reset(String token) {
        return base.resolve("reset-password.html#token=" + token).toASCIIString();
    }
}
