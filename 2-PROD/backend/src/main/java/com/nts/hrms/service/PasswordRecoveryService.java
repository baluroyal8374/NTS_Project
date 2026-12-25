package com.nts.hrms.service;

import com.nts.hrms.model.AppUser;
import com.nts.hrms.repository.UserRepo;
import com.nts.hrms.util.AppTime;
import com.nts.hrms.util.SecureCodes;
import jakarta.annotation.PreDestroy;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.reactive.TransactionalOperator;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
public class PasswordRecoveryService {
    private static final Map<String, String> ACCEPTED =
            Map.of("message", "If the information matches a registered account, a reset link will be sent.");
    private static final Map<String, String> OK = Map.of("status", "ok");
    private static final int EXPIRES_MINUTES = 30;
    private final UserRepo users;
    private final DatabaseClient db;
    private final PasswordEncoder encoder;
    private final TransactionalOperator transactions;
    private final AuditService audit;
    private final PortalLinks links;
    private final ObjectProvider<JavaMailSender> mail;
    private final String smtpHost;
    private final String from;
    private final ThreadPoolExecutor delivery = new ThreadPoolExecutor(1, 2, 30, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(100), Thread.ofPlatform().daemon().name("password-recovery-", 0).factory());

    public PasswordRecoveryService(UserRepo users, DatabaseClient db, PasswordEncoder encoder,
                                   TransactionalOperator transactions, AuditService audit, PortalLinks links,
                                   ObjectProvider<JavaMailSender> mail, @Value("${spring.mail.host:}") String smtpHost,
                                   @Value("${app.mail-from:}") String from) {
        this.users = users;
        this.db = db;
        this.encoder = encoder;
        this.transactions = transactions;
        this.audit = audit;
        this.links = links;
        this.mail = mail;
        this.smtpHost = smtpHost;
        this.from = from;
    }

    @PreDestroy
    void stopDelivery() { delivery.shutdownNow(); }

    public Mono<Address> address(String actor, String target) {
        return permitAccount(actor, target, false).flatMap(u -> email(u.userCode())
                .map(Address::new).defaultIfEmpty(new Address("")));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mono<Address> setAddress(String actor, String target, Address input) {
        String email = input.email() == null ? "" : input.email().trim();
        if (!email.isEmpty() && !isAddress(email))
            return Mono.error(bad("Enter one valid recovery email address"));
        return permitAccount(actor, target, true)
                .flatMap(u -> email(u.userCode()).defaultIfEmpty("").flatMap(old -> {
                    if (old.equalsIgnoreCase(email)) return Mono.just(new Address(old));
                    Mono<Void> save = email.isEmpty()
                            ? db.sql("DELETE FROM account_recovery WHERE user_code = :user").bind("user", u.userCode()).then()
                            : db.sql("""
                                    INSERT INTO account_recovery (user_code, email) VALUES (:user, :email)
                                    ON DUPLICATE KEY UPDATE email = :email
                                    """).bind("user", u.userCode()).bind("email", email).then();
                    return save.then(db.sql("DELETE FROM password_resets WHERE user_code = :user")
                                    .bind("user", u.userCode()).then())
                            .then(audit.record(actor, "RECOVERY_EMAIL_CHANGED", u.userCode(),
                                    email.isEmpty() ? "Recovery email removed" : old.isEmpty()
                                            ? "Recovery email configured" : "Recovery email replaced"))
                            .thenReturn(new Address(email));
                }));
    }

    /** People set their own address. The password is asked for because this address can reset it. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mono<Address> setOwnAddress(String user, OwnAddress input) {
        return users.findByUserCode(user)
                .filter(u -> input.password() != null && encoder.matches(input.password(), u.passwordHash()))
                .switchIfEmpty(Mono.error(bad("Current password is incorrect")))
                .flatMap(u -> setAddress(user, user, new Address(input.email())));
    }

    /** Accepts jobs before any account lookup so the HTTP response does not reveal registration or delivery. */
    public Mono<Map<String, String>> request(Start input) {
        if (smtpHost.isBlank() || from.isBlank() || mail.getIfAvailable() == null)
            return Mono.error(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Password reset email is not configured. Contact HR."));
        String code = normalize(input.userId());
        String email = input.email() == null ? "" : input.email().trim();
        if (code.isEmpty() || code.length() > 20 || !isAddress(email)) return Mono.just(ACCEPTED);
        try {
            delivery.execute(() -> send(code, email));
        } catch (RejectedExecutionException e) {
            log.warn("Password recovery queue is full");
        }
        return Mono.just(ACCEPTED);
    }

    private void send(String code, String requestedEmail) {
        try {
            Delivery job = transactions.transactional(users.lockAccount(code).flatMap(u -> email(u.userCode())
                            .filter(registered -> registered.equalsIgnoreCase(requestedEmail))
                            .flatMap(registered -> prepare(u.userCode(), registered))))
                    .block(Duration.ofSeconds(10));
            if (job == null) return;
            var message = new SimpleMailMessage();
            message.setFrom(from);
            message.setTo(job.email());
            message.setSubject("Reset your NTS Portal password");
            message.setText("Use this link to reset your NTS Portal password. It expires in " + EXPIRES_MINUTES + " minutes.\n\n"
                    + links.reset(job.token()) + "\n\nIf you did not request a reset, you can ignore this email.");
            mail.getObject().send(message);
        } catch (RuntimeException e) {
            // SMTP failures can contain the recipient or the mail body in their exception details.
            log.warn("Password recovery delivery failed ({})", e.getClass().getSimpleName());
        }
    }

    private Mono<Delivery> prepare(String code, String email) {
        LocalDateTime now = now();
        return db.sql("""
                SELECT requested_at FROM password_resets WHERE user_code = :user
                """).bind("user", code).map((r, m) -> r.get("requested_at", LocalDateTime.class)).one()
                .defaultIfEmpty(now.minusMinutes(2))
                .filter(last -> !last.isAfter(now.minusMinutes(1)))
                .flatMap(last -> {
                    String token = SecureCodes.generate();
                    return db.sql("""
                            INSERT INTO password_resets (user_code, token_hash, requested_at, expires_at, used_at)
                            VALUES (:user, :hash, :requestedAt, :expiresAt, NULL)
                            ON DUPLICATE KEY UPDATE token_hash = :hash, requested_at = :requestedAt,
                              expires_at = :expiresAt, used_at = NULL
                            """).bind("user", code).bind("hash", SecureCodes.hash(token))
                            .bind("requestedAt", now).bind("expiresAt", now.plusMinutes(EXPIRES_MINUTES)).then()
                            .thenReturn(new Delivery(email, token));
                });
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Mono<Map<String, String>> finish(Finish input) {
        if (!SecureCodes.valid(input.token())) return Mono.error(invalidToken());
        String password = input.newPassword();
        if (password == null || password.isBlank() || password.length() < 8
                || password.length() > 72 || password.getBytes(StandardCharsets.UTF_8).length > 72)
            return Mono.error(bad("Use at least 8 characters and at most 72 UTF-8 bytes"));
        if (password.equals(AuthService.STARTING_PASSWORD))
            return Mono.error(bad("Choose a password different from the one new accounts start with"));
        String hash = SecureCodes.hash(input.token());
        return db.sql("""
                SELECT user_code FROM password_resets
                WHERE token_hash = :hash AND used_at IS NULL AND expires_at > :now
                """).bind("hash", hash).bind("now", now()).map((r, m) -> r.get("user_code", String.class)).one()
                .flatMap(users::lockAccount).switchIfEmpty(Mono.error(invalidToken()))
                .flatMap(u -> consume(u.userCode(), hash)
                        .then(Mono.fromCallable(() -> encoder.encode(password)).subscribeOn(Schedulers.boundedElastic()))
                        .flatMap(encoded -> db.sql("UPDATE users SET password_hash = :password WHERE user_code = :user")
                                .bind("password", encoded).bind("user", u.userCode()).then())
                        .then(audit.record(u.userCode(), "PASSWORD_RESET", u.userCode(), "Password reset by registered email"))
                        .thenReturn(OK));
    }

    private Mono<Void> consume(String user, String hash) {
        return db.sql("""
                UPDATE password_resets SET used_at = :now
                WHERE user_code = :user AND token_hash = :hash AND used_at IS NULL AND expires_at > :now
                """).bind("user", user).bind("hash", hash).bind("now", now()).fetch().rowsUpdated()
                .flatMap(n -> n == 1 ? Mono.empty() : Mono.error(invalidToken()));
    }

    private Mono<String> email(String code) {
        return db.sql("SELECT email FROM account_recovery WHERE user_code = :user")
                .bind("user", code).map((r, m) -> r.get("email", String.class)).one();
    }

    private Mono<AppUser> permitAccount(String actor, String target, boolean lock) {
        String code = normalize(target);
        Mono<AppUser> found = lock ? users.lockAccount(code) : users.findByUserCode(code);
        return found.filter(u -> !"ADMIN".equals(u.role()) || actor.equals(u.userCode()))
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found")));
    }

    private static boolean isAddress(String value) {
        if (value.length() > 254 || value.chars().anyMatch(c -> Character.isWhitespace(c) || Character.isISOControl(c))) return false;
        try {
            var address = new InternetAddress(value, true);
            address.validate();
            return value.equals(address.getAddress()) && address.getPersonal() == null;
        } catch (AddressException e) {
            return false;
        }
    }

    private static LocalDateTime now() { return LocalDateTime.now(AppTime.IST).withNano(0); }
    private static String normalize(String value) { return value == null ? "" : value.trim().toUpperCase(Locale.ROOT); }
    private static ResponseStatusException bad(String msg) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, msg); }
    private static ResponseStatusException invalidToken() { return bad("This reset link is invalid, expired, or already used. Request a new link."); }

    private record Delivery(String email, String token) {}
    public record Address(String email) {}
    public record OwnAddress(String email, String password) {}
    public record Start(String userId, String email) {}
    public record Finish(String token, String newPassword) {}
}
