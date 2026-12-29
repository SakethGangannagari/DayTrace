-- Apply to the DayTrace schema after 005. Existing active and inactive rows retain their statuses.
USE daytrace_db;
ALTER TABLE approved_members MODIFY COLUMN status
  ENUM('active','inactive','pending','rejected') NOT NULL DEFAULT 'pending';
