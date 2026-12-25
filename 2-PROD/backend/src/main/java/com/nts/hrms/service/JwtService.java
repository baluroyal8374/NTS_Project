package com.nts.hrms.service;

import com.nts.hrms.model.AppUser;
import com.nts.hrms.repository.UserRepo;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Date;
import java.util.List;

@Service
public class JwtService {
    private final SecretKey key;
    private final SecretKey stampKey;
    private final UserRepo users;

    public JwtService(@Value("${app.jwt-secret}") String secret, UserRepo users) {
        if (secret == null || secret.isBlank() || secret.startsWith("change-me"))
            throw new IllegalStateException("JWT_SECRET is not set. Set it to 32+ random characters before starting the backend.");
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32)
            throw new IllegalStateException("JWT_SECRET is too short. Use at least 32 random characters.");
        key = Keys.hmacShaKeyFor(bytes);
        stampKey = new SecretKeySpec(bytes, "HmacSHA256");
        this.users = users;
    }

    /** mustChangePassword marks a session that may only choose a new password; changing it ends the session. */
    public String create(AppUser u, boolean mustChangePassword) {
        return Jwts.builder().subject(u.userCode()).claim("role", u.role()).claim("authv", stamp(u)).claim("mustChangePassword", mustChangePassword)
                .issuedAt(new Date()).expiration(new Date(System.currentTimeMillis() + 8 * 3_600_000L))
                .signWith(key).compact();
    }

    public Mono<Authentication> authenticate(String token) {
        try {
            Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
            String user = claims.getSubject();
            String stamp = claims.get("authv", String.class);
            if (user == null || stamp == null) return Mono.empty();
            boolean mustChange = Boolean.TRUE.equals(claims.get("mustChangePassword", Boolean.class));
            byte[] expected = stamp.getBytes(StandardCharsets.US_ASCII);
            return users.findByUserCode(user)
                    .filter(u -> MessageDigest.isEqual(expected, stamp(u).getBytes(StandardCharsets.US_ASCII)))
                    // Without a role the session can only reach the /api/me paths listed in SecurityConfig.
                    .map(u -> new UsernamePasswordAuthenticationToken(u.userCode(), null, mustChange ? List.of()
                            : List.of(new SimpleGrantedAuthority("ROLE_" + u.role()))));
        } catch (JwtException | IllegalArgumentException e) {
            return Mono.empty();
        }
    }

    private String stamp(AppUser user) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(stampKey);
            byte[] state = ("nts-credential-version:" + user.userCode() + ":" + user.passwordHash())
                    .getBytes(StandardCharsets.UTF_8);
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(state));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Could not calculate the session stamp", e);
        }
    }
}
