import { Router } from 'express';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import {
  mapAttachmentRow,
  mapEntryRow,
  mapNotificationRow,
  mapReminderRow,
  mapTaskRow,
  mapUserRow,
} from '../utils/mappers.js';
import { getNowPartsInTimezone, toMysqlDateTime } from '../utils/dateUtils.js';
import { computeNextRunUtc } from '../utils/reminderSchedule.js';

const router = Router();

const BUILT_IN_REMINDERS = [
  {
    id: 'rem-daily',
    title: 'Daily Diary Writing Reminder',
    description: 'Pause for 5 minutes to record today’s work, mood, and reflections.',
    time: '21:00',
    frequency: 'Daily',
    type: 'daily_diary',
  },
  {
    id: 'rem-otd',
    title: 'On This Day Memory Check',
    description: 'Rediscover moments you wrote on this exact date in previous years.',
    time: '08:00',
    frequency: 'Daily',
    type: 'on_this_day',
  },
  {
    id: 'rem-tasks',
    title: 'Pending Tasks Morning Nudge',
    description: 'Review your highest-priority pending work tasks before deep focus.',
    time: '10:30',
    frequency: 'Weekdays',
    type: 'pending_tasks',
  },
];

export async function ensureUserExists(authUser, preferredName = '') {
  const uid = authUser.uid;
  const displayName =
    preferredName?.trim() ||
    authUser.name?.trim() ||
    authUser.email?.split('@')[0] ||
    'DayTrace User';
  const email = authUser.email || `${uid}@firebase.local`;
  const today = getNowPartsInTimezone(env.defaultTimezone).dateStr;

  const [existing] = await pool.execute('SELECT id FROM users WHERE id = ?', [uid]);
  if (existing.length > 0) return false;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT IGNORE INTO users (id, name, email, avatar_url, joined_at)
       VALUES (?, ?, ?, ?, ?)`,
      [uid, displayName, email, authUser.picture || '', today]
    );
    await conn.execute(
      `INSERT IGNORE INTO user_settings (user_id, timezone)
       VALUES (?, ?)`,
      [uid, env.defaultTimezone]
    );
    for (const rem of BUILT_IN_REMINDERS) {
      const cat =
        rem.type === 'on_this_day'
          ? 'on_this_day'
          : rem.type === 'daily_diary'
          ? 'diary'
          : 'tasks';
      const nextUtc = computeNextRunUtc(
        { frequency: rem.frequency, time: rem.time },
        env.defaultTimezone
      );
      await conn.execute(
        `INSERT IGNORE INTO reminders
         (id, user_id, title, description, reminder_time, frequency, type, category, enabled, browser_push_enabled, built_in, next_run_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?)`,
        [
          `${uid.slice(0, 8)}-${rem.id}`,
          uid,
          rem.title,
          rem.description,
          rem.time,
          rem.frequency,
          rem.type,
          cat,
          nextUtc ? toMysqlDateTime(nextUtc) : null,
        ]
      );
    }
    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

router.get('/', async (req, res, next) => {
  try {
    const uid = req.user.uid;
    const preferredName = typeof req.query.name === 'string' ? req.query.name : '';
    await ensureUserExists(req.user, preferredName);

    const [
      [userRows],
      [settingsRows],
      [entryRows],
      [attachmentRows],
      [taskRows],
      [reminderRows],
      [notificationRows],
    ] = await Promise.all([
      pool.execute('SELECT * FROM users WHERE id = ?', [uid]),
      pool.execute('SELECT * FROM user_settings WHERE user_id = ?', [uid]),
      pool.execute(
        'SELECT * FROM diary_entries WHERE user_id = ? ORDER BY entry_date DESC, created_at DESC',
        [uid]
      ),
      pool.execute('SELECT * FROM attachments WHERE user_id = ? ORDER BY created_at ASC', [uid]),
      pool.execute('SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC', [uid]),
      pool.execute('SELECT * FROM reminders WHERE user_id = ? ORDER BY built_in DESC, reminder_time ASC', [uid]),
      pool.execute(
        'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100',
        [uid]
      ),
    ]);

    const attByEntry = new Map();
    for (const a of attachmentRows) {
      const mapped = mapAttachmentRow(a);
      if (!attByEntry.has(mapped.entryId)) attByEntry.set(mapped.entryId, []);
      attByEntry.get(mapped.entryId).push(mapped);
    }

    const user = {
      ...mapUserRow(userRows[0], settingsRows[0]),
      accessRole: req.user.accessRole || 'member',
      isAdmin: Boolean(req.user.isAdmin),
    };
    const entries = entryRows.map((row) => mapEntryRow(row, attByEntry.get(row.id) || []));

    res.json({
      user,
      preferences: user.preferences,
      entries,
      tasks: taskRows.map(mapTaskRow),
      reminders: reminderRows.map(mapReminderRow),
      notifications: notificationRows.map(mapNotificationRow),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
