package com.nts.hrms.service;

import lombok.RequiredArgsConstructor;
import com.nts.hrms.model.AppUser;
import com.nts.hrms.model.LoginReq;
import com.nts.hrms.model.PwReq;
import com.nts.hrms.model.UserView;
import com.nts.hrms.repository.UserRepo;
import org.springframework.http.HttpStatus;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AuthService {
    /** Given to new accounts by default. Whoever signs in with it must choose their own password first. */
    public static final String STARTING_PASSWORD = "welcome123";

    private final UserRepo users; private final PasswordEncoder enc; private final JwtService jwt;
    private final DatabaseClient db;
    private final PasswordRecoveryService recovery;

    public Mono<Map<String, Object>> login(LoginReq r) {
        return users.findByUserCode(r.userId().trim().toUpperCase())
                .filter(u -> enc.matches(r.password(), u.passwordHash()))
                .map(u -> {
                    boolean mustChange = STARTING_PASSWORD.equals(r.password());
                    return Map.<String, Object>of("token", jwt.create(u, mustChange), "user", UserView.of(u, mustChange));
                })
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid ID or password")));
    }

    public Mono<UserView> me(String userCode, boolean mustChangePassword) {
        return users.findByUserCode(userCode).map(u -> UserView.of(u, mustChangePassword));
    }

    @Transactional
    public Mono<Map<String, String>> changePassword(String userCode, PwReq r) {
        if (r.newPassword() == null || r.newPassword().length() < 6)
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "New password must be at least 6 characters"));
        if (r.newPassword().equals(r.oldPassword()) || r.newPassword().equals(STARTING_PASSWORD))
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a new password that is different from the one you were given"));
        return users.lockAccount(userCode)
                .filter(u -> r.oldPassword() != null && enc.matches(r.oldPassword(), u.passwordHash()))
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect")))
                .flatMap(u -> users.save(new AppUser(u.id(), u.userCode(), u.name(), u.role(), enc.encode(r.newPassword()),
                        u.branch(), u.course(), u.designation(), u.annualCtc(), u.uan())))
                .then(db.sql("DELETE FROM password_resets WHERE user_code = :user").bind("user", userCode).then())
                .then(r.recoveryEmail() == null || r.recoveryEmail().isBlank() ? Mono.empty()
                        : recovery.setAddress(userCode, userCode, new PasswordRecoveryService.Address(r.recoveryEmail())))
                .thenReturn(Map.of("status", "ok"));
    }
}
