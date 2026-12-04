-- Optional manual upgrade. Select the existing HRMS database first.
-- Run when both timestamp columns are missing. The v4.4.1 backend also checks on startup.
ALTER TABLE work_logs
  ADD COLUMN in_progress_at DATETIME NULL,
  ADD COLUMN completed_at DATETIME NULL;
