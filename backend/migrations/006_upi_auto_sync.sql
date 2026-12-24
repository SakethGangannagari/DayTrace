-- Migration 006: UPI Auto-Sync Support (super.money Android Companion App)
-- Safe & idempotent for MySQL Workbench execution on daytrace_db & Railway MySQL.
-- Preserves all existing financial_transactions and user records.

USE daytrace_db;

DROP PROCEDURE IF EXISTS dt_add_col_if_missing;
DROP PROCEDURE IF EXISTS dt_add_idx_if_missing;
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

-- Extend financial_transactions for refund/cashback/self-transfer separation & dedup
CALL dt_add_col_if_missing(
  'financial_transactions',
  'entry_kind',
  "`entry_kind` ENUM('standard', 'refund', 'cashback', 'self_transfer') NOT NULL DEFAULT 'standard' AFTER `transaction_type`"
);
CALL dt_add_col_if_missing(
  'financial_transactions',
  'source',
  "`source` VARCHAR(32) NOT NULL DEFAULT 'manual' AFTER `notes`"
);
CALL dt_add_col_if_missing(
  'financial_transactions',
  'external_ref',
  "`external_ref` VARCHAR(128) DEFAULT NULL AFTER `source`"
);
CALL dt_add_col_if_missing(
  'financial_transactions',
  'merchant',
  "`merchant` VARCHAR(160) DEFAULT NULL AFTER `external_ref`"
);
CALL dt_add_col_if_missing(
  'financial_transactions',
  'is_auto_synced',
  "`is_auto_synced` TINYINT(1) NOT NULL DEFAULT 0 AFTER `merchant`"
);
CALL dt_add_idx_if_missing(
  'financial_transactions',
  'uq_fin_user_external_ref',
  'UNIQUE KEY `uq_fin_user_external_ref` (`user_id`, `external_ref`)'
);
CALL dt_add_idx_if_missing(
  'financial_transactions',
  'idx_fin_user_kind_date',
  'KEY `idx_fin_user_kind_date` (`user_id`, `entry_kind`, `transaction_date` DESC)'
);

-- Per-user UPI Auto-Sync preferences & connection status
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

DROP PROCEDURE IF EXISTS dt_add_col_if_missing;
DROP PROCEDURE IF EXISTS dt_add_idx_if_missing;
