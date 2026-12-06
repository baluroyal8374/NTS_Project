package com.nts.hrms.service;

import com.nts.hrms.util.AppTime;
import lombok.RequiredArgsConstructor;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AuditService {
    private static final int PAGE_SIZE = 50;
    private final DatabaseClient db;

    public Mono<Void> record(String actor, String action, String target, String details) {
        return db.sql("""
                INSERT INTO hr_audit_log (actor, action, target, details, occurred_at)
                VALUES (:actor, :action, :target, :details, :occurredAt)
                """).bind("actor", actor).bind("action", action).bind("target", target)
                .bind("details", details).bind("occurredAt", LocalDateTime.now(AppTime.IST).withNano(0)).then();
    }

    public Mono<Page> page(Long before) {
        String where = before == null ? "" : " WHERE id < :before";
        var query = db.sql("SELECT id, actor, action, target, details, occurred_at FROM hr_audit_log"
                + where + " ORDER BY id DESC LIMIT " + (PAGE_SIZE + 1));
        if (before != null) query = query.bind("before", before);
        return query.map((row, meta) -> new Entry(row.get("id", Long.class), row.get("actor", String.class),
                        row.get("action", String.class), row.get("target", String.class),
                        row.get("details", String.class),
                        row.get("occurred_at", LocalDateTime.class).atZone(AppTime.IST).toOffsetDateTime()))
                .all().collectList().map(rows -> rows.size() <= PAGE_SIZE ? new Page(rows, null)
                        : new Page(rows.subList(0, PAGE_SIZE), Long.toString(rows.get(PAGE_SIZE - 1).id())));
    }

    public record Entry(long id, String actor, String action, String target, String details, OffsetDateTime occurredAt) {}
    public record Page(List<Entry> entries, String nextBefore) {}
}
