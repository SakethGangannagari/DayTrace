-- ============================================================================
-- DayTrace Safe Migration 003: financial_transactions table
-- Run this file directly in MySQL Workbench on database daytrace_db.
-- Does NOT modify or delete any existing tables or records.
-- ============================================================================

USE `daytrace_db`;

CREATE TABLE IF NOT EXISTS `financial_transactions` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(128) NOT NULL COMMENT 'Firebase Auth UID',
  `transaction_type` ENUM('income', 'expense') NOT NULL,
  `amount` DECIMAL(15, 2) NOT NULL COMMENT 'Exact INR currency value (> 0)',
  `transaction_date` DATE NOT NULL COMMENT 'Local calendar date YYYY-MM-DD',
  `transaction_time` TIME DEFAULT NULL COMMENT 'Optional 24-hour time',
  `category` VARCHAR(60) NOT NULL,
  `description` VARCHAR(255) NOT NULL COMMENT 'Reason / description',
  `payment_method` VARCHAR(40) NOT NULL DEFAULT 'UPI',
  `notes` TEXT,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_fin_user_date` (`user_id`, `transaction_date` DESC),
  KEY `idx_fin_user_type_date` (`user_id`, `transaction_type`, `transaction_date` DESC),
  KEY `idx_fin_user_category` (`user_id`, `category`),
  CONSTRAINT `chk_fin_amount_positive` CHECK (`amount` > 0),
  CONSTRAINT `fk_financial_transactions_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
