package com.nts.hrms.config;

import lombok.RequiredArgsConstructor;
import com.nts.hrms.repository.UserRepo;

import com.nts.hrms.model.AppUser;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import java.math.BigDecimal;
import java.util.List;

/** Creates demo accounts on an empty database, only when SEED_DEMO_USERS=true (local testing). */
@Component
@ConditionalOnProperty(name = "app.seed-demo-users", havingValue = "true")
@RequiredArgsConstructor
public class Seeder implements ApplicationRunner {
    private final UserRepo users; private final PasswordEncoder enc;

    @Override
    public void run(ApplicationArguments args) {
        users.count().filter(c -> c == 0).flatMapMany(c -> users.saveAll(List.of(
            new AppUser(null, "ADMIN", "HR Admin", "ADMIN", enc.encode("admin123"), "Tirupati", null, null, null, null),
            emp("NTS001", "Ravi Kumar", "Tirupati", "Trainer – Java", 1500000),
            emp("NTS002", "Sneha Reddy", "Bengaluru", "Trainer – Python", 960000),
            new AppUser(null, "STU001", "Anitha M", "STUDENT", enc.encode("stu123"), "Tirupati", "Java Full Stack", null, null, null),
            new AppUser(null, "STU002", "Karthik B", "STUDENT", enc.encode("stu123"), "Bengaluru", "MERN Stack", null, null, null)
        ))).blockLast();
    }

    private AppUser emp(String code, String name, String branch, String role, long ctc) {
        return new AppUser(null, code, name, "EMPLOYEE", enc.encode("emp123"), branch, null, role, BigDecimal.valueOf(ctc), null);
    }
}
