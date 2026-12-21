-- ============================================================================
-- DayTrace Safe Migration 002: Optional Task start_time and end_time
-- Preserves all existing tasks and user records.
-- Stores times in 24-hour TIME format; displayed as 12-hour AM/PM in UI.
-- ============================================================================

USE `daytrace_db`;

SET @st_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'start_time'
);
SET @sql_st := IF(
  @st_exists = 0,
  'ALTER TABLE `tasks` ADD COLUMN `start_time` TIME NULL DEFAULT NULL AFTER `due_date`',
  'SELECT ''start_time already exists'' AS info'
);
PREPARE stmt1 FROM @sql_st;
EXECUTE stmt1;
DEALLOCATE PREPARE stmt1;

SET @et_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'end_time'
);
SET @sql_et := IF(
  @et_exists = 0,
  'ALTER TABLE `tasks` ADD COLUMN `end_time` TIME NULL DEFAULT NULL AFTER `start_time`',
  'SELECT ''end_time already exists'' AS info'
);
PREPARE stmt2 FROM @sql_et;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;
