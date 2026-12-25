-- Read-only. Shows, for each employee and intern, the old blank days that the first start of the
-- 2-day attendance rule would mark Absent. Run it before restarting the backend with that version.
USE nts_hrms;
WITH RECURSIVE today AS (
  SELECT DATE(UTC_TIMESTAMP() + INTERVAL 330 MINUTE) AS ist
), staff AS (
  SELECT u.user_code, u.name,
         COALESCE((SELECT DATE(MAX(l.occurred_at)) + INTERVAL 1 DAY FROM hr_audit_log l
                   WHERE l.action = 'ACCOUNT_CREATED' AND l.target = u.user_code),
                  (SELECT MIN(a.att_date) FROM attendance a WHERE a.user_code = u.user_code)) AS counts_from
  FROM users u WHERE u.role IN ('EMPLOYEE', 'INTERN')
), days AS (
  SELECT user_code, name, counts_from, counts_from AS day FROM staff, today
  WHERE counts_from <= today.ist - INTERVAL 3 DAY
  UNION ALL
  SELECT d.user_code, d.name, d.counts_from, d.day + INTERVAL 1 DAY FROM days d, today
  WHERE d.day < today.ist - INTERVAL 3 DAY
)
SELECT d.user_code, d.name, d.counts_from, COUNT(*) AS days_to_mark_absent,
       MIN(d.day) AS first_day, MAX(d.day) AS last_day
FROM days d
WHERE DAYOFWEEK(d.day) <> 1
  AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.user_code = d.user_code AND a.att_date = d.day)
  AND NOT EXISTS (SELECT 1 FROM leave_requests r WHERE r.user_code = d.user_code AND r.status = 'PENDING'
                  AND d.day BETWEEN r.start_date AND r.end_date)
GROUP BY d.user_code, d.name, d.counts_from
ORDER BY d.user_code;
