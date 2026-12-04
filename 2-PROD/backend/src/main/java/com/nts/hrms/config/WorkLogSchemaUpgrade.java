package com.nts.hrms.config;

import io.r2dbc.spi.R2dbcException;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization;
import org.springframework.dao.DataAccessException;
import org.springframework.r2dbc.core.DatabaseClient;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

/** Adds timestamp columns to existing work-log tables after schema.sql has run. */
@Component
@DependsOnDatabaseInitialization
public class WorkLogSchemaUpgrade implements InitializingBean {
    private static final int MYSQL_DUPLICATE_COLUMN = 1060;

    private final DatabaseClient db;

    public WorkLogSchemaUpgrade(DatabaseClient db) {
        this.db = db;
    }

    @Override
    public void afterPropertiesSet() {
        addColumnIfMissing("in_progress_at")
                .then(addColumnIfMissing("completed_at"))
                .block();
    }

    private Mono<Void> addColumnIfMissing(String column) {
        return db.sql("""
                SELECT COLUMN_NAME
                FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'work_logs' AND COLUMN_NAME = :column
                """)
                .bind("column", column)
                .fetch().one().hasElement()
                .flatMap(exists -> {
                    if (exists) return Mono.empty();

                    return db.sql("ALTER TABLE work_logs ADD COLUMN " + column + " DATETIME NULL")
                            .then()
                            .onErrorResume(DataAccessException.class, error -> {
                                // Another instance may have added the column after our check.
                                if (error.getMostSpecificCause() instanceof R2dbcException cause
                                        && cause.getErrorCode() == MYSQL_DUPLICATE_COLUMN) {
                                    return Mono.empty();
                                }
                                return Mono.error(error);
                            });
                });
    }
}
