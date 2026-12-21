-- Migration 004: Persistent Scheduled Reminders, Snooze, Delivery Logs, Task Reminders & FCM Push Tokens
-- Safe & idempotent for MySQL Workbench execution on daytrace_db (preserves all existing records).

USE daytrace_db;

-- 1. Extend reminders table with scheduling, recurrence, category & delivery metadata
SET @db = DATABASE();

DROP PROCEDURE IF EXISTS dt_add_col_if_missing;
DELIMITER $$
CREATE PROCEDURE dt_add_col_if_missing(IN tbl VARCHAR(64), IN col VARCHAR(64), IN ddl TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN ', ddl);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DROP PROCEDURE IF EXISTS dt_add_idx_if_missing$$
CREATE PROCEDURE dt_add_idx_if_missing(IN tbl VARCHAR(64), IN idx VARCHAR(64), IN ddl TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND INDEX_NAME = idx
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', tbl, '` ADD ', ddl);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$
DELIMITER ;

-- reminders columns
CALL dt_add_col_if_missing('reminders', 'reminder_date', '`reminder_date` DATE NULL AFTER `reminder_time`');
CALL dt_add_col_if_missing('reminders', 'custom_days', '`custom_days` VARCHAR(64) NULL AFTER `frequency`');
CALL dt_add_col_if_missing('reminders', 'category', '`category` VARCHAR(40) NOT NULL DEFAULT ''custom'' AFTER `type`');
CALL dt_add_col_if_missing('reminders', 'browser_push_enabled', '`browser_push_enabled` TINYINT(1) NOT NULL DEFAULT 1 AFTER `enabled`');
CALL dt_add_col_if_missing('reminders', 'task_id', '`task_id` VARCHAR(64) NULL AFTER `built_in`');
CALL dt_add_col_if_missing('reminders', 'next_run_at', '`next_run_at` DATETIME NULL AFTER `task_id`');
CALL dt_add_col_if_missing('reminders', 'last_run_at', '`last_run_at` DATETIME NULL AFTER `next_run_at`');
CALL dt_add_col_if_missing('reminders', 'last_status', '`last_status` VARCHAR(32) NULL AFTER `last_run_at`');
CALL dt_add_idx_if_missing('reminders', 'idx_reminders_next_run', 'INDEX `idx_reminders_next_run` (`enabled`, `next_run_at`)');
CALL dt_add_idx_if_missing('reminders', 'idx_reminders_task', 'INDEX `idx_reminders_task` (`task_id`)');

-- notifications columns
CALL dt_add_col_if_missing('notifications', 'snoozed_until', '`snoozed_until` DATETIME NULL AFTER `is_read`');
CALL dt_add_col_if_missing('notifications', 'delivery_status', '`delivery_status` VARCHAR(32) NOT NULL DEFAULT ''delivered'' AFTER `snoozed_until`');
CALL dt_add_col_if_missing('notifications', 'reminder_id', '`reminder_id` VARCHAR(64) NULL AFTER `delivery_status`');
CALL dt_add_col_if_missing('notifications', 'push_status', '`push_status` VARCHAR(32) NULL AFTER `reminder_id`');
CALL dt_add_idx_if_missing('notifications', 'idx_notifications_snooze', 'INDEX `idx_notifications_snooze` (`user_id`, `snoozed_until`)');

-- tasks columns (optional task-specific reminder settings)
CALL dt_add_col_if_missing('tasks', 'reminder_option', '`reminder_option` VARCHAR(32) NULL AFTER `end_time`');
CALL dt_add_col_if_missing('tasks', 'reminder_custom_time', '`reminder_custom_time` TIME NULL AFTER `reminder_option`');

-- FCM device push tokens
CREATE TABLE IF NOT EXISTS `push_tokens` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` VARCHAR(128) NOT NULL,
  `token` VARCHAR(512) NOT NULL,
  `device_label` VARCHAR(120) NULL,
  `last_seen_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_push_token` (`token`(255)),
  INDEX `idx_push_tokens_user` (`user_id`),
  CONSTRAINT `fk_push_tokens_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Persistent notification delivery attempt audit log
CREATE TABLE IF NOT EXISTS `reminder_delivery_logs` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` VARCHAR(128) NOT NULL,
  `reminder_id` VARCHAR(64) NULL,
  `task_id` VARCHAR(64) NULL,
  `scheduled_for` DATETIME NULL,
  `attempted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `channel` VARCHAR(32) NOT NULL DEFAULT 'in_app',
  `status` VARCHAR(32) NOT NULL,
  `reason` VARCHAR(255) NULL,
  INDEX `idx_rdl_user_attempted` (`user_id`, `attempted_at` DESC),
  INDEX `idx_rdl_reminder` (`reminder_id`),
  CONSTRAINT `fk_rdl_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS dt_add_col_if_missing;
DROP PROCEDURE IF EXISTS dt_add_idx_if_missing;
