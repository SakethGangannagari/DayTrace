import { pool } from '../src/config/db.js';
import { computeNextRunUtc } from '../src/utils/reminderSchedule.js';
import { toMysqlDateTime } from '../src/utils/dateUtils.js';

async function columnExists(table, column) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function indexExists(table, indexName) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, indexName]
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
  // reminders
  await addCol('reminders', 'reminder_date', '`reminder_date` DATE NULL AFTER `reminder_time`');
  await addCol('reminders', 'custom_days', '`custom_days` VARCHAR(64) NULL AFTER `frequency`');
  await addCol('reminders', 'category', "`category` VARCHAR(40) NOT NULL DEFAULT 'custom' AFTER `type`");
  await addCol('reminders', 'browser_push_enabled', '`browser_push_enabled` TINYINT(1) NOT NULL DEFAULT 1 AFTER `enabled`');
  await addCol('reminders', 'task_id', '`task_id` VARCHAR(64) NULL AFTER `built_in`');
  await addCol('reminders', 'next_run_at', '`next_run_at` DATETIME NULL AFTER `task_id`');
  await addCol('reminders', 'last_run_at', '`last_run_at` DATETIME NULL AFTER `next_run_at`');
  await addCol('reminders', 'last_status', '`last_status` VARCHAR(32) NULL AFTER `last_run_at`');
  await addIdx('reminders', 'idx_reminders_next_run', 'INDEX `idx_reminders_next_run` (`enabled`, `next_run_at`)');
  await addIdx('reminders', 'idx_reminders_task', 'INDEX `idx_reminders_task` (`task_id`)');

  // notifications
  await addCol('notifications', 'snoozed_until', '`snoozed_until` DATETIME NULL AFTER `is_read`');
  await addCol('notifications', 'delivery_status', "`delivery_status` VARCHAR(32) NOT NULL DEFAULT 'delivered' AFTER `snoozed_until`");
  await addCol('notifications', 'reminder_id', '`reminder_id` VARCHAR(64) NULL AFTER `delivery_status`');
  await addCol('notifications', 'push_status', '`push_status` VARCHAR(32) NULL AFTER `reminder_id`');
  await addIdx('notifications', 'idx_notifications_snooze', 'INDEX `idx_notifications_snooze` (`user_id`, `snoozed_until`)');

  // tasks
  await addCol('tasks', 'reminder_option', '`reminder_option` VARCHAR(32) NULL AFTER `end_time`');
  await addCol('tasks', 'reminder_custom_time', '`reminder_custom_time` TIME NULL AFTER `reminder_option`');

  // push_tokens
  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`push_tokens\` (
      \`id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
      \`user_id\` VARCHAR(128) NOT NULL,
      \`token\` VARCHAR(512) NOT NULL,
      \`device_label\` VARCHAR(120) NULL,
      \`last_seen_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY \`uq_push_token\` (\`token\`(255)),
      INDEX \`idx_push_tokens_user\` (\`user_id\`),
      CONSTRAINT \`fk_push_tokens_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // reminder_delivery_logs
  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`reminder_delivery_logs\` (
      \`id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
      \`user_id\` VARCHAR(128) NOT NULL,
      \`reminder_id\` VARCHAR(64) NULL,
      \`task_id\` VARCHAR(64) NULL,
      \`scheduled_for\` DATETIME NULL,
      \`attempted_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`channel\` VARCHAR(32) NOT NULL DEFAULT 'in_app',
      \`status\` VARCHAR(32) NOT NULL,
      \`reason\` VARCHAR(255) NULL,
      INDEX \`idx_rdl_user_attempted\` (\`user_id\`, \`attempted_at\` DESC),
      INDEX \`idx_rdl_reminder\` (\`reminder_id\`),
      CONSTRAINT \`fk_rdl_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Backfill built-in reminder categories & compute next_run_at for existing reminders
  const [rows] = await pool.execute(
    `SELECT r.*, COALESCE(s.timezone, 'Asia/Kolkata') AS tz
     FROM reminders r
     LEFT JOIN user_settings s ON s.user_id = r.user_id`
  );
  for (const r of rows) {
    const cat =
      r.type === 'on_this_day'
        ? 'on_this_day'
        : r.type === 'daily_diary'
        ? 'diary'
        : r.type === 'pending_tasks'
        ? 'tasks'
        : r.category || 'custom';
    const nextRun = r.enabled
      ? computeNextRunUtc(
          {
            frequency: r.frequency,
            time: r.reminder_time,
            reminderDate: r.reminder_date ? String(r.reminder_date).slice(0, 10) : null,
            customDays: r.custom_days,
          },
          r.tz
        )
      : null;
    await pool.execute(
      'UPDATE reminders SET category = ?, next_run_at = ? WHERE id = ?',
      [cat, nextRun ? toMysqlDateTime(nextRun) : null, r.id]
    );
  }

  console.log('Migration 004 completed successfully. Backfilled', rows.length, 'reminders.');
  await pool.end();
}

run().catch(async (err) => {
  console.error('Migration 004 failed:', err);
  await pool.end().catch(() => {});
  process.exit(1);
});
