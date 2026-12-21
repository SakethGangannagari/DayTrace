import { pool } from '../src/config/db.js';

try {
  await pool.execute(
    "ALTER TABLE tasks MODIFY COLUMN status ENUM('pending', 'in_progress', 'completed', 'on_hold') NOT NULL DEFAULT 'pending'"
  );

  const [[col]] = await pool.execute(
    'SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    ['tasks', 'progress_percentage']
  );

  if (col.cnt === 0) {
    await pool.execute(
      'ALTER TABLE tasks ADD COLUMN progress_percentage TINYINT UNSIGNED NULL DEFAULT NULL AFTER status, ADD CONSTRAINT chk_tasks_progress_range CHECK (progress_percentage IS NULL OR (progress_percentage >= 0 AND progress_percentage <= 100))'
    );
  }

  const [r1] = await pool.execute(
    "UPDATE tasks SET progress_percentage = 100 WHERE status = 'completed' AND progress_percentage IS NULL"
  );
  const [r2] = await pool.execute(
    "UPDATE tasks SET progress_percentage = 0 WHERE status = 'pending' AND progress_percentage IS NULL"
  );

  const [verify] = await pool.execute(
    'SELECT id, title, status, progress_percentage FROM tasks'
  );
  console.log(
    JSON.stringify(
      {
        migration: '001_tasks_progress_and_on_hold',
        columnAdded: col.cnt === 0,
        updatedCompleted: r1.affectedRows,
        updatedPending: r2.affectedRows,
        totalTasksPreserved: verify.length,
        rows: verify,
      },
      null,
      2
    )
  );
} finally {
  await pool.end();
}
