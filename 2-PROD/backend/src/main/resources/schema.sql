CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_code VARCHAR(20) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL,
  role VARCHAR(10) NOT NULL, password_hash VARCHAR(100) NOT NULL, branch VARCHAR(30), course VARCHAR(60),
  designation VARCHAR(60), annual_ctc DECIMAL(12,2), uan VARCHAR(20));
CREATE TABLE IF NOT EXISTS fresher_declarations (
  user_id BIGINT PRIMARY KEY, FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS attendance (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_code VARCHAR(20) NOT NULL, att_date DATE NOT NULL,
  status CHAR(1) NOT NULL, check_in TIME, check_out TIME, UNIQUE KEY uq_att (user_code, att_date));
CREATE TABLE IF NOT EXISTS payslips (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_code VARCHAR(20) NOT NULL, pay_month CHAR(7) NOT NULL,
  working_days INT, paid_days INT, lop_days INT, basic DECIMAL(10,2), hra DECIMAL(10,2), special_allowance DECIMAL(10,2),
  gross DECIMAL(10,2), pf DECIMAL(10,2), pt DECIMAL(10,2), tds DECIMAL(10,2), net DECIMAL(10,2),
  annual_ctc DECIMAL(12,2), generated_at DATETIME, UNIQUE KEY uq_pay (user_code, pay_month));
CREATE TABLE IF NOT EXISTS site_visits (
  visit_date DATE PRIMARY KEY, hits BIGINT NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS site_visit_details (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  visited_at DATETIME(3) NOT NULL,
  ip_address VARCHAR(45),
  device_type VARCHAR(16) NOT NULL,
  visit_key CHAR(36),
  UNIQUE KEY uq_site_visit_key (visit_key)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS education (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_code VARCHAR(20) NOT NULL, qualification VARCHAR(30) NOT NULL,
  institution VARCHAR(120) NOT NULL, passing_year INT NOT NULL, score VARCHAR(20), file_path VARCHAR(80),
  status VARCHAR(10) NOT NULL DEFAULT 'PENDING', KEY ix_edu_user (user_code), KEY ix_edu_status (status));
CREATE TABLE IF NOT EXISTS experience (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_code VARCHAR(20) NOT NULL, kind VARCHAR(12) NOT NULL, company VARCHAR(120) NOT NULL,
  role_title VARCHAR(80) NOT NULL, start_date DATE NOT NULL, end_date DATE, is_current TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(500), file_path VARCHAR(80), status VARCHAR(10) NOT NULL DEFAULT 'PENDING',
  KEY ix_exp_user (user_code), KEY ix_exp_status (status));
CREATE TABLE IF NOT EXISTS work_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_code VARCHAR(20) NOT NULL, log_date DATE NOT NULL, task VARCHAR(200) NOT NULL,
  hours DECIMAL(4,1) NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'DONE',
  in_progress_at DATETIME NULL, completed_at DATETIME NULL, KEY ix_wl_user_date (user_code, log_date));
CREATE TABLE IF NOT EXISTS sheet_links (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, user_code VARCHAR(20) NOT NULL UNIQUE, url VARCHAR(500) NOT NULL);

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
