import { pool } from '../src/config/db.js';

async function columnExists(table, column) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function indexExists(table, idx) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, idx]
  );
  return rows.length > 0;
}

async function addCol(table, column, ddl) {
  if (!(await columnExists(table, column))) {
    await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN ${ddl}`);
    console.log(`Added ${table}.${column}`);
  }
}

async function addIdx(table, idx, ddl) {
  if (!(await indexExists(table, idx))) {
    await pool.query(`ALTER TABLE \`${table}\` ADD ${ddl}`);
    console.log(`Added index ${table}.${idx}`);
  }
}

async function run() {
  await addCol(
    'financial_transactions',
    'entry_kind',
    "`entry_kind` ENUM('standard', 'refund', 'cashback', 'self_transfer') NOT NULL DEFAULT 'standard' AFTER `transaction_type`"
  );
  await addCol(
    'financial_transactions',
    'source',
    "`source` VARCHAR(32) NOT NULL DEFAULT 'manual' AFTER `notes`"
  );
  await addCol(
    'financial_transactions',
    'external_ref',
    "`external_ref` VARCHAR(128) DEFAULT NULL AFTER `source`"
  );
  await addCol(
    'financial_transactions',
    'merchant',
    "`merchant` VARCHAR(160) DEFAULT NULL AFTER `external_ref`"
  );
  await addCol(
    'financial_transactions',
    'is_auto_synced',
    "`is_auto_synced` TINYINT(1) NOT NULL DEFAULT 0 AFTER `merchant`"
  );
  await addIdx(
    'financial_transactions',
    'uq_fin_user_external_ref',
    'UNIQUE KEY `uq_fin_user_external_ref` (`user_id`, `external_ref`)'
  );
  await addIdx(
    'financial_transactions',
    'idx_fin_user_kind_date',
    'KEY `idx_fin_user_kind_date` (`user_id`, `entry_kind`, `transaction_date` DESC)'
  );

  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`upi_sync_settings\` (
      \`user_id\` VARCHAR(128) NOT NULL,
      \`enabled\` TINYINT(1) NOT NULL DEFAULT 1,
      \`auto_categorize\` TINYINT(1) NOT NULL DEFAULT 1,
      \`source_package\` VARCHAR(120) NOT NULL DEFAULT 'money.super.payments',
      \`device_name\` VARCHAR(120) DEFAULT NULL,
      \`last_sync_at\` DATETIME DEFAULT NULL,
      \`last_sync_count\` INT UNSIGNED NOT NULL DEFAULT 0,
      \`total_synced_count\` INT UNSIGNED NOT NULL DEFAULT 0,
      \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`user_id\`),
      CONSTRAINT \`fk_upi_sync_settings_user\`
        FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
        ON DELETE CASCADE
        ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  console.log('Migration 006 completed successfully (UPI auto-sync schema ready).');
  await pool.end();
}

run().catch(async (err) => {
  console.error('Migration 006 failed:', err);
  await pool.end().catch(() => {});
  process.exit(1);
});
