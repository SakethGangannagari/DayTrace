import { pool } from '../src/config/db.js';

try {
  const [[st]] = await pool.execute(
    'SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    ['tasks', 'start_time']
  );
  if (st.cnt === 0) {
    await pool.execute(
      'ALTER TABLE tasks ADD COLUMN start_time TIME NULL DEFAULT NULL AFTER due_date'
    );
  }

  const [[et]] = await pool.execute(
    'SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    ['tasks', 'end_time']
  );
  if (et.cnt === 0) {
    await pool.execute(
      'ALTER TABLE tasks ADD COLUMN end_time TIME NULL DEFAULT NULL AFTER start_time'
    );
  }

  const [cols] = await pool.execute('DESCRIBE tasks');
  console.log(
    JSON.stringify(
      {
        migration: '002_tasks_start_end_time',
        addedStartTime: st.cnt === 0,
        addedEndTime: et.cnt === 0,
        timeColumns: cols.filter((c) => ['due_date', 'start_time', 'end_time'].includes(c.Field)),
      },
      null,
      2
    )
  );
} finally {
  await pool.end();
}
