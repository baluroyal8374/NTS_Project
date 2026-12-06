-- Additive migration for leave, issued certificates, account recovery and audit.
USE nts_hrms;

CREATE TABLE IF NOT EXISTS leave_balances (
  user_code VARCHAR(20) PRIMARY KEY,
  remaining_days INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_leave_balance_user FOREIGN KEY (user_code) REFERENCES users(user_code) ON DELETE CASCADE,
  CONSTRAINT ck_paid_days_remaining CHECK (remaining_days >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS leave_requests (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_code VARCHAR(20) NOT NULL,
  leave_type VARCHAR(6) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  work_days INT NOT NULL,
  reason VARCHAR(500),
  status VARCHAR(10) NOT NULL,
  requested_at DATETIME NOT NULL,
  reviewed_by VARCHAR(20),
  reviewed_at DATETIME,
  review_note VARCHAR(500),
  KEY ix_leave_user_dates (user_code, status, start_date, end_date),
  KEY ix_leave_review (status, id),
  CONSTRAINT fk_leave_request_user FOREIGN KEY (user_code) REFERENCES users(user_code) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS issued_certificates (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_code VARCHAR(20) NOT NULL,
  recipient_name VARCHAR(100) NOT NULL,
  certificate_type VARCHAR(12) NOT NULL,
  programme VARCHAR(120) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  issued_date DATE NOT NULL,
  issued_by VARCHAR(20) NOT NULL,
  verification_code CHAR(43) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  UNIQUE KEY uq_certificate_code (verification_code),
  UNIQUE KEY uq_certificate_programme (user_code, certificate_type, programme, start_date, end_date),
  CONSTRAINT fk_issued_certificate_user FOREIGN KEY (user_code) REFERENCES users(user_code) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_recovery (
  user_code VARCHAR(20) PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  CONSTRAINT fk_recovery_user FOREIGN KEY (user_code) REFERENCES users(user_code) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_resets (
  user_code VARCHAR(20) PRIMARY KEY,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  requested_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME,
  UNIQUE KEY uq_reset_token_hash (token_hash),
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_code) REFERENCES users(user_code) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS hr_audit_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor VARCHAR(20) NOT NULL,
  action VARCHAR(40) NOT NULL,
  target VARCHAR(80) NOT NULL,
  details VARCHAR(500) NOT NULL,
  occurred_at DATETIME NOT NULL
) ENGINE=InnoDB;
