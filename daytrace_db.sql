-- ============================================================================
-- DayTrace — Clean Complete MySQL Schema (daytrace_db)
-- Execute directly in MySQL Workbench (MySQL 8.0+) or Railway MySQL console.
-- Contains schema, constraints, and indexes ONLY (no personal or test data).
-- Charset: utf8mb4_unicode_ci (supports emojis & international text)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `daytrace_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `daytrace_db`;

-- ----------------------------------------------------------------------------
-- 1. users (keyed by Firebase Authentication UID)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(128) NOT NULL COMMENT 'Firebase Auth UID',
  `name` VARCHAR(160) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `access_role` ENUM('admin', 'member') NOT NULL DEFAULT 'member',
  `role` VARCHAR(120) DEFAULT '',
  `location` VARCHAR(160) DEFAULT '',
  `bio` TEXT,
  `avatar_url` MEDIUMTEXT,
  `joined_at` DATE DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. user_settings (per-user timezone, theme, notification & leap-day prefs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_settings` (
  `user_id` VARCHAR(128) NOT NULL,
  `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  `theme` ENUM('light', 'dark', 'system') NOT NULL DEFAULT 'light',
  `hide_private_content` TINYINT(1) NOT NULL DEFAULT 1,
  `include_leap_day_on_feb28` TINYINT(1) NOT NULL DEFAULT 1,
  `daily_reminder_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `daily_reminder_time` CHAR(5) NOT NULL DEFAULT '21:00',
  `on_this_day_reminder_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `on_this_day_reminder_time` CHAR(5) NOT NULL DEFAULT '08:00',
  `pending_task_reminder_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `pending_task_reminder_time` CHAR(5) NOT NULL DEFAULT '10:30',
  `browser_notifications_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_user_settings_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. diary_entries (local calendar date + month_day MM-DD for On This Day)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `diary_entries` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `entry_date` DATE NOT NULL COMMENT 'Local calendar date YYYY-MM-DD',
  `month_day` CHAR(5) NOT NULL COMMENT 'MM-DD index column for On This Day',
  `entry_year` SMALLINT UNSIGNED NOT NULL,
  `category` VARCHAR(40) NOT NULL DEFAULT 'personal',
  `mood` VARCHAR(40) NOT NULL DEFAULT 'calm',
  `content_html` LONGTEXT,
  `work_completed` TEXT,
  `pending_work` TEXT,
  `learned_today` TEXT,
  `personal_experiences` TEXT,
  `tomorrow_plan` TEXT,
  `tags_json` JSON DEFAULT NULL,
  `is_favorite` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('draft', 'published') NOT NULL DEFAULT 'published',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_entries_user_date` (`user_id`, `entry_date` DESC),
  KEY `idx_entries_on_this_day` (`user_id`, `status`, `month_day`, `entry_year` DESC),
  KEY `idx_entries_user_fav` (`user_id`, `is_favorite`),
  KEY `idx_entries_user_cat_mood` (`user_id`, `category`, `mood`),
  CONSTRAINT `fk_diary_entries_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. attachments (photo attachments linked to diary entries)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `attachments` (
  `id` VARCHAR(64) NOT NULL,
  `entry_id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(128) NOT NULL,
  `url` LONGTEXT NOT NULL COMMENT 'Storage URL or base64 data URL',
  `caption` VARCHAR(255) DEFAULT '',
  `mime_type` VARCHAR(100) DEFAULT 'image/jpeg',
  `file_size` INT UNSIGNED DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_attachments_entry` (`entry_id`),
  KEY `idx_attachments_user` (`user_id`),
  CONSTRAINT `fk_attachments_entry`
    FOREIGN KEY (`entry_id`) REFERENCES `diary_entries` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT `fk_attachments_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. tasks (daily work tracker with progress, timings & optional reminders)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tasks` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT,
  `status` ENUM('pending', 'in_progress', 'completed', 'on_hold') NOT NULL DEFAULT 'pending',
  `progress_percentage` TINYINT UNSIGNED DEFAULT NULL,
  `priority` ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
  `due_date` DATE DEFAULT NULL,
  `start_time` TIME DEFAULT NULL,
  `end_time` TIME DEFAULT NULL,
  `reminder_option` VARCHAR(32) DEFAULT NULL,
  `reminder_custom_time` TIME DEFAULT NULL,
  `category` VARCHAR(40) NOT NULL DEFAULT 'work',
  `completed_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tasks_user_status` (`user_id`, `status`),
  KEY `idx_tasks_user_due` (`user_id`, `due_date`),
  CONSTRAINT `chk_tasks_progress_range` CHECK (`progress_percentage` IS NULL OR (`progress_percentage` >= 0 AND `progress_percentage` <= 100)),
  CONSTRAINT `fk_tasks_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. reminders (built-in, custom & task-linked persistent scheduled reminders)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `reminders` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `description` VARCHAR(500) DEFAULT '',
  `reminder_time` CHAR(5) NOT NULL DEFAULT '21:00',
  `reminder_date` DATE DEFAULT NULL,
  `frequency` VARCHAR(40) NOT NULL DEFAULT 'Daily',
  `custom_days` VARCHAR(64) DEFAULT NULL,
  `type` ENUM('daily_diary', 'on_this_day', 'pending_tasks', 'custom') NOT NULL DEFAULT 'custom',
  `category` VARCHAR(40) NOT NULL DEFAULT 'custom',
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `browser_push_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `built_in` TINYINT(1) NOT NULL DEFAULT 0,
  `task_id` VARCHAR(64) DEFAULT NULL,
  `next_run_at` DATETIME DEFAULT NULL,
  `last_run_at` DATETIME DEFAULT NULL,
  `last_status` VARCHAR(32) DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_reminders_user_enabled` (`user_id`, `enabled`, `reminder_time`),
  KEY `idx_reminders_next_run` (`enabled`, `next_run_at`),
  KEY `idx_reminders_task` (`task_id`),
  CONSTRAINT `fk_reminders_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. notifications (in-app notification centre with snooze & deduplication)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` VARCHAR(128) NOT NULL,
  `user_id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `body` VARCHAR(600) NOT NULL,
  `type` VARCHAR(40) NOT NULL DEFAULT 'custom',
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `snoozed_until` DATETIME DEFAULT NULL,
  `delivery_status` VARCHAR(32) NOT NULL DEFAULT 'delivered',
  `reminder_id` VARCHAR(64) DEFAULT NULL,
  `push_status` VARCHAR(32) DEFAULT NULL,
  `dedupe_key` VARCHAR(160) DEFAULT NULL,
  `link` VARCHAR(200) DEFAULT '/notifications',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_notifications_user_dedupe` (`user_id`, `dedupe_key`),
  KEY `idx_notifications_user_read` (`user_id`, `is_read`, `created_at` DESC),
  KEY `idx_notifications_snooze` (`user_id`, `snoozed_until`),
  CONSTRAINT `fk_notifications_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. financial_transactions (isolated personal cash-flow income & expenses)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `financial_transactions` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(128) NOT NULL COMMENT 'Firebase Auth UID',
  `transaction_type` ENUM('income', 'expense') NOT NULL,
  `entry_kind` ENUM('standard', 'refund', 'cashback', 'self_transfer') NOT NULL DEFAULT 'standard',
  `amount` DECIMAL(15, 2) NOT NULL COMMENT 'Exact INR currency value (> 0)',
  `transaction_date` DATE NOT NULL COMMENT 'Local calendar date YYYY-MM-DD',
  `transaction_time` TIME DEFAULT NULL COMMENT 'Optional 24-hour time',
  `category` VARCHAR(60) NOT NULL,
  `description` VARCHAR(255) NOT NULL COMMENT 'Reason / description',
  `payment_method` VARCHAR(40) NOT NULL DEFAULT 'UPI',
  `notes` TEXT,
  `source` VARCHAR(32) NOT NULL DEFAULT 'manual',
  `external_ref` VARCHAR(128) DEFAULT NULL,
  `merchant` VARCHAR(160) DEFAULT NULL,
  `is_auto_synced` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_fin_user_external_ref` (`user_id`, `external_ref`),
  KEY `idx_fin_user_date` (`user_id`, `transaction_date` DESC),
  KEY `idx_fin_user_type_date` (`user_id`, `transaction_type`, `transaction_date` DESC),
  KEY `idx_fin_user_kind_date` (`user_id`, `entry_kind`, `transaction_date` DESC),
  KEY `idx_fin_user_category` (`user_id`, `category`),
  CONSTRAINT `chk_fin_amount_positive` CHECK (`amount` > 0),
  CONSTRAINT `fk_financial_transactions_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. push_tokens (Firebase Cloud Messaging device tokens per user)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `push_tokens` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` VARCHAR(128) NOT NULL,
  `token` VARCHAR(512) NOT NULL,
  `device_label` VARCHAR(120) DEFAULT NULL,
  `last_seen_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_push_token` (`token`(255)),
  KEY `idx_push_tokens_user` (`user_id`),
  CONSTRAINT `fk_push_tokens_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. reminder_delivery_logs (persistent audit trail of delivery attempts)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `reminder_delivery_logs` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `user_id` VARCHAR(128) NOT NULL,
  `reminder_id` VARCHAR(64) DEFAULT NULL,
  `task_id` VARCHAR(64) DEFAULT NULL,
  `scheduled_for` DATETIME DEFAULT NULL,
  `attempted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `channel` VARCHAR(32) NOT NULL DEFAULT 'in_app',
  `status` VARCHAR(32) NOT NULL,
  `reason` VARCHAR(255) DEFAULT NULL,
  KEY `idx_rdl_user_attempted` (`user_id`, `attempted_at` DESC),
  KEY `idx_rdl_reminder` (`reminder_id`),
  CONSTRAINT `fk_rdl_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. approved_members (invite-only email allowlist & access roles)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `approved_members` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `email` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'member') NOT NULL DEFAULT 'member',
  `status` ENUM('active', 'inactive', 'pending', 'rejected') NOT NULL DEFAULT 'pending',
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

-- ----------------------------------------------------------------------------
-- 12. upi_sync_settings (per-user super.money Android companion auto-sync prefs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `upi_sync_settings` (
  `user_id` VARCHAR(128) NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `auto_categorize` TINYINT(1) NOT NULL DEFAULT 1,
  `source_package` VARCHAR(120) NOT NULL DEFAULT 'money.super.payments',
  `device_name` VARCHAR(120) DEFAULT NULL,
  `last_sync_at` DATETIME DEFAULT NULL,
  `last_sync_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_synced_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_upi_sync_settings_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
