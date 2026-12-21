-- ============================================================================
-- DayTrace Safe Migration 001: Task progress_percentage & on_hold status
-- Preserves all existing tasks and user records.
-- Does NOT invent progress percentages for existing in_progress tasks.
-- ============================================================================

USE `daytrace_db`;

-- 1. Expand status ENUM to include 'on_hold'
ALTER TABLE `tasks`
  MODIFY COLUMN `status` ENUM('pending', 'in_progress', 'completed', 'on_hold')
  NOT NULL DEFAULT 'pending';

-- 2. Add nullable progress_percentage (0..100) only if missing
SET @col_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'tasks'
    AND COLUMN_NAME = 'progress_percentage'
);

SET @alter_sql := IF(
  @col_exists = 0,
  'ALTER TABLE `tasks` ADD COLUMN `progress_percentage` TINYINT UNSIGNED NULL DEFAULT NULL AFTER `status`, ADD CONSTRAINT `chk_tasks_progress_range` CHECK (`progress_percentage` IS NULL OR (`progress_percentage` >= 0 AND `progress_percentage` <= 100))',
  'SELECT ''progress_percentage already exists'' AS info'
);

PREPARE stmt FROM @alter_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Initialize ONLY completed -> 100 and pending -> 0 (leave in_progress NULL!)
UPDATE `tasks`
SET `progress_percentage` = 100
WHERE `status` = 'completed' AND `progress_percentage` IS NULL;

UPDATE `tasks`
SET `progress_percentage` = 0
WHERE `status` = 'pending' AND `progress_percentage` IS NULL;
