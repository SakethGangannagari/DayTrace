import { pool } from '../src/config/db.js';

async function columnExists(table, column) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function run() {
  if (!(await columnExists('users', 'access_role'))) {
    await pool.query(
      "ALTER TABLE `users` ADD COLUMN `access_role` ENUM('admin', 'member') NOT NULL DEFAULT 'member' AFTER `email`"
    );
    console.log('Added users.access_role');
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`approved_members\` (
      \`id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
      \`email\` VARCHAR(255) NOT NULL,
      \`role\` ENUM('admin', 'member') NOT NULL DEFAULT 'member',
      \`status\` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
      \`firebase_uid\` VARCHAR(128) DEFAULT NULL,
      \`display_name\` VARCHAR(160) DEFAULT NULL,
      \`notes\` VARCHAR(255) DEFAULT NULL,
      \`added_by_uid\` VARCHAR(128) DEFAULT NULL,
      \`last_login_at\` DATETIME DEFAULT NULL,
      \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY \`uq_approved_members_email\` (\`email\`),
      KEY \`idx_approved_members_status\` (\`status\`),
      KEY \`idx_approved_members_uid\` (\`firebase_uid\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  console.log('Migration 005 completed successfully (approved_members + users.access_role).');
  await pool.end();
}

run().catch(async (err) => {
  console.error('Migration 005 failed:', err);
  await pool.end().catch(() => {});
  process.exit(1);
});
