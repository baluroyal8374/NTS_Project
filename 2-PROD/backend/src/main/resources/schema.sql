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
