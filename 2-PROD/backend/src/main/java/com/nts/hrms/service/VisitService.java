package com.nts.hrms.service;

import com.nts.hrms.model.VisitDevice;
import com.nts.hrms.util.AppTime;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Mono;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class VisitService {
    private static final int PAGE_SIZE = 50;
    private final DatabaseClient db;

    @Transactional
    public Mono<Map<String, Long>> record(String ipAddress, VisitDevice device, UUID visitKey) {
        LocalDateTime visitedAt = LocalDateTime.now(AppTime.IST).truncatedTo(ChronoUnit.MILLIS);
        var insert = db.sql("""
                INSERT INTO site_visit_details (visited_at, ip_address, device_type, visit_key)
                VALUES (:visitedAt, :ipAddress, :deviceType, :visitKey)
                """).bind("visitedAt", visitedAt).bind("deviceType", device.name());
        insert = ipAddress == null ? insert.bindNull("ipAddress", String.class) : insert.bind("ipAddress", ipAddress);
        insert = visitKey == null ? insert.bindNull("visitKey", String.class) : insert.bind("visitKey", visitKey.toString());

        // A retry can reuse the same visit key after the browser loses a response.
        return insert.fetch().rowsUpdated()
                .map(rows -> rows == 1)
                .onErrorReturn(DuplicateKeyException.class, false)
                .flatMap(added -> added ? increment(visitedAt.toLocalDate()) : Mono.empty())
                .then(stats());
    }

    private Mono<Void> increment(LocalDate date) {
        return db.sql("""
                INSERT INTO site_visits (visit_date, hits) VALUES (:date, 1)
                ON DUPLICATE KEY UPDATE hits = hits + 1
                """).bind("date", date).then();
    }

    public Mono<Map<String, Long>> stats() {
        LocalDate today = LocalDate.now(AppTime.IST);
        return db.sql("""
                SELECT CAST(COALESCE(SUM(hits), 0) AS SIGNED) AS total,
                       CAST(COALESCE(SUM(CASE WHEN visit_date = :today THEN hits END), 0) AS SIGNED) AS today,
                       CAST(COALESCE(SUM(CASE WHEN visit_date BETWEEN :weekStart AND :today THEN hits END), 0)
                            AS SIGNED) AS week
                FROM site_visits
                """).bind("today", today).bind("weekStart", today.minusDays(6))
                .map((row, meta) -> Map.of("total", row.get("total", Long.class),
                        "today", row.get("today", Long.class), "week", row.get("week", Long.class)))
                .one();
    }

    public Mono<VisitPage> page(Long before) {
        String filter = before == null ? "" : " WHERE id < :before";
        var query = db.sql("SELECT id, visited_at, ip_address, device_type FROM site_visit_details"
                + filter + " ORDER BY id DESC LIMIT " + (PAGE_SIZE + 1));
        if (before != null) query = query.bind("before", before);

        var entries = query.map((row, meta) -> new VisitEntry(row.get("id", Long.class),
                        row.get("visited_at", LocalDateTime.class).atZone(AppTime.IST).toOffsetDateTime(),
                        row.get("ip_address", String.class), VisitDevice.valueOf(row.get("device_type", String.class))))
                .all().collectList();
        return Mono.zip(stats(), entries, (counts, rows) -> {
            boolean hasMore = rows.size() > PAGE_SIZE;
            List<VisitEntry> page = hasMore ? rows.subList(0, PAGE_SIZE) : rows;
            return new VisitPage(counts, page, hasMore ? Long.toString(page.getLast().id()) : null);
        });
    }

    public record VisitEntry(long id, OffsetDateTime visitedAt, String ipAddress, VisitDevice deviceType) {}
    public record VisitPage(Map<String, Long> counts, List<VisitEntry> visits, String nextBefore) {}
}
