-- Creates visit detail storage on the existing MySQL database.
-- The daily visit totals remain in site_visits.
USE nts_hrms;

CREATE TABLE IF NOT EXISTS site_visit_details (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  visited_at DATETIME(3) NOT NULL,
  ip_address VARCHAR(45),
  device_type VARCHAR(16) NOT NULL,
  visit_key CHAR(36),
  UNIQUE KEY uq_site_visit_key (visit_key)
) ENGINE=InnoDB;
