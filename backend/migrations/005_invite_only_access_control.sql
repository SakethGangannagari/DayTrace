-- Migration 005: Invite-Only Access Control (approved_members table & users.role)
-- Safe & idempotent for MySQL Workbench execution on daytrace_db.
-- Preserves all existing users, diaries, tasks, finances, and reminders.
--
-- IMPORTANT: After running this migration, set ADMIN_FIREBASE_UID in backend/.env
-- to your Firebase Auth UID, and optionally approve your existing email manually:
--   INSERT IGNORE INTO approved_members (email, role, status)
--   VALUES ('your-admin-email@example.com', 'admin', 'active');

USE daytrace_db;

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
DELIMITER ;

CALL dt_add_col_if_missing(
  'users',
  'role',
  "`role` VARCHAR(120) DEFAULT ''"
);
CALL dt_add_col_if_missing(
  'users',
  'access_role',
  "`access_role` ENUM('admin', 'member') NOT NULL DEFAULT 'member' AFTER `email`"
);

CREATE TABLE IF NOT EXISTS `approved_members` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `email` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'member') NOT NULL DEFAULT 'member',
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `firebase_uid` VARCHAR(128) DEFAULT NULL,
  `display_name` VARCHAR(160) DEFAULT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `added_by_uid` VARCHAR(128) DEFAULT NULL,
  `last_login_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_approved_members_email` (`email`),
  KEY `idx_approved_members_status` (`status`),
  KEY `idx_approved_members_uid` (`firebase_uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS dt_add_col_if_missing;
