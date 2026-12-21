import { Router } from 'express';
import { pool } from '../config/db.js';
import { ensureUserExists } from './bootstrap.js';
import { mapNotificationRow, mapReminderRow } from '../utils/mappers.js';
import { cleanText } from '../utils/sanitize.js';
import { parseDateStr, toMysqlDateTime } from '../utils/dateUtils.js';
import {
  computeNextRunUtc,
  normalizeCustomDays,
  normalizeFrequency,
} from '../utils/reminderSchedule.js';
import { buildReminderPayload } from '../jobs/scheduler.js';
import { logDeliveryAttempt, sendPushToUser } from '../services/pushService.js';

const router = Router();

const VALID_CATEGORIES = new Set(['on_this_day', 'diary', 'tasks', 'custom']);

async function getUserSettings(uid) {
  const [[row]] = await pool.execute('SELECT * FROM user_settings WHERE user_id = ?', [uid]);
  return {
    timezone: row?.timezone || 'Asia/Kolkata',
    hide_private_content: row?.hide_private_content ?? 1,
    include_leap_day_on_feb28: row?.include_leap_day_on_feb28 ?? 1,
    browser_notifications_enabled: row?.browser_notifications_enabled ?? 0,
  };
}

function parseTimeHHMM(val) {
  const s = String(val || '').trim();
  const m = /^(\d{2}):(\d{2})/.exec(s);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${m[1]}:${m[2]}`;
}

async function syncBuiltInToUserSettings(uid, reminderRow) {
  if (!reminderRow?.built_in) return;
  if (reminderRow.type === 'daily_diary') {
    await pool.execute(
      'UPDATE user_settings SET daily_reminder_enabled = ?, daily_reminder_time = ? WHERE user_id = ?',
      [reminderRow.enabled ? 1 : 0, reminderRow.reminder_time, uid]
    );
  } else if (reminderRow.type === 'on_this_day') {
    await pool.execute(
      'UPDATE user_settings SET on_this_day_reminder_enabled = ?, on_this_day_reminder_time = ? WHERE user_id = ?',
      [reminderRow.enabled ? 1 : 0, reminderRow.reminder_time, uid]
    );
  } else if (reminderRow.type === 'pending_tasks') {
    await pool.execute(
      'UPDATE user_settings SET pending_task_reminder_enabled = ?, pending_task_reminder_time = ? WHERE user_id = ?',
      [reminderRow.enabled ? 1 : 0, reminderRow.reminder_time, uid]
    );
  }
}

router.get('/', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const [rows] = await pool.execute(
      `SELECT * FROM reminders
       WHERE user_id = ?
       ORDER BY built_in DESC, (task_id IS NOT NULL) ASC, reminder_time ASC`,
      [req.user.uid]
    );
    res.json({ reminders: rows.map(mapReminderRow) });
  } catch (err) {
    next(err);
  }
});

// Recent delivery attempts log for transparency & debugging
router.get('/logs', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const [rows] = await pool.execute(
      `SELECT id, reminder_id, task_id, scheduled_for, attempted_at, channel, status, reason
       FROM reminder_delivery_logs
       WHERE user_id = ?
       ORDER BY attempted_at DESC
       LIMIT 50`,
      [req.user.uid]
    );
    res.json({
      logs: rows.map((r) => ({
        id: r.id,
        reminderId: r.reminder_id,
        taskId: r.task_id,
        scheduledFor: r.scheduled_for ? `${String(r.scheduled_for).replace(' ', 'T')}Z` : null,
        attemptedAt: r.attempted_at ? `${String(r.attempted_at).replace(' ', 'T')}Z` : null,
        channel: r.channel,
        status: r.status,
        reason: r.reason || '',
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const title = cleanText(req.body.title, 160);
    if (!title) return res.status(400).json({ error: 'Reminder title is required.' });

    const time = parseTimeHHMM(req.body.time || '09:00');
    if (!time) return res.status(400).json({ error: 'Invalid reminder time. Expected HH:MM (24-hour).' });

    const { frequency, customDays: legacyDays } = normalizeFrequency(req.body.frequency);
    const customDays =
      frequency === 'Custom days'
        ? normalizeCustomDays(req.body.customDays || legacyDays)
        : null;
    if (frequency === 'Custom days' && !customDays) {
      return res.status(400).json({ error: 'Select at least one day for Custom days.' });
    }

    let reminderDate = null;
    if (req.body.reminderDate) {
      const parsedDate = parseDateStr(String(req.body.reminderDate));
      if (!parsedDate) {
        return res.status(400).json({ error: 'Invalid reminder date (YYYY-MM-DD).' });
      }
      reminderDate = parsedDate.dateStr;
    }

    const category = VALID_CATEGORIES.has(req.body.category) ? req.body.category : 'custom';
    const enabled = req.body.enabled === undefined ? true : Boolean(req.body.enabled);
    const browserPushEnabled =
      req.body.browserPushEnabled === undefined ? true : Boolean(req.body.browserPushEnabled);

    const settings = await getUserSettings(uid);
    const nextUtc = enabled
      ? computeNextRunUtc({ frequency, time, reminderDate, customDays }, settings.timezone)
      : null;

    const id = `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await pool.execute(
      `INSERT INTO reminders
       (id, user_id, title, description, reminder_time, reminder_date, frequency, custom_days,
        type, category, enabled, browser_push_enabled, built_in, next_run_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'custom', ?, ?, ?, 0, ?)`,
      [
        id,
        uid,
        title,
        cleanText(req.body.description, 500),
        time,
        reminderDate,
        frequency,
        customDays,
        category,
        enabled ? 1 : 0,
        browserPushEnabled ? 1 : 0,
        nextUtc ? toMysqlDateTime(nextUtc) : null,
      ]
    );

    const [[row]] = await pool.execute('SELECT * FROM reminders WHERE id = ? AND user_id = ?', [
      id,
      uid,
    ]);
    res.status(201).json({ reminder: mapReminderRow(row) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const uid = req.user.uid;
    const [[existing]] = await pool.execute(
      'SELECT * FROM reminders WHERE id = ? AND user_id = ?',
      [req.params.id, uid]
    );
    if (!existing) return res.status(404).json({ error: 'Reminder not found.' });

    const title =
      req.body.title !== undefined ? cleanText(req.body.title, 160) : existing.title;
    if (!title) return res.status(400).json({ error: 'Reminder title is required.' });

    const description =
      req.body.description !== undefined
        ? cleanText(req.body.description, 500)
        : existing.description;

    const time =
      req.body.time !== undefined
        ? parseTimeHHMM(req.body.time)
        : existing.reminder_time;
    if (!time) return res.status(400).json({ error: 'Invalid reminder time. Expected HH:MM (24-hour).' });

    const freqRaw = req.body.frequency !== undefined ? req.body.frequency : existing.frequency;
    const { frequency, customDays: legacyDays } = normalizeFrequency(freqRaw);
    const customDays =
      frequency === 'Custom days'
        ? normalizeCustomDays(
            req.body.customDays !== undefined
              ? req.body.customDays
              : legacyDays || existing.custom_days
          )
        : null;
    if (frequency === 'Custom days' && !customDays) {
      return res.status(400).json({ error: 'Select at least one day for Custom days.' });
    }

    let reminderDate = existing.reminder_date
      ? String(existing.reminder_date).slice(0, 10)
      : null;
    if (req.body.reminderDate !== undefined) {
      if (!req.body.reminderDate) {
        reminderDate = null;
      } else {
        const parsedDate = parseDateStr(String(req.body.reminderDate));
        if (!parsedDate) {
          return res.status(400).json({ error: 'Invalid reminder date (YYYY-MM-DD).' });
        }
        reminderDate = parsedDate.dateStr;
      }
    }

    const category =
      req.body.category !== undefined && VALID_CATEGORIES.has(req.body.category)
        ? req.body.category
        : existing.category;

    const enabled =
      req.body.enabled !== undefined ? Boolean(req.body.enabled) : Boolean(existing.enabled);
    const browserPushEnabled =
      req.body.browserPushEnabled !== undefined
        ? Boolean(req.body.browserPushEnabled)
        : Boolean(existing.browser_push_enabled);

    const settings = await getUserSettings(uid);
    const nextUtc = enabled
      ? computeNextRunUtc({ frequency, time, reminderDate, customDays }, settings.timezone)
      : null;

    await pool.execute(
      `UPDATE reminders
       SET title = ?, description = ?, reminder_time = ?, reminder_date = ?,
           frequency = ?, custom_days = ?, category = ?, enabled = ?,
           browser_push_enabled = ?, next_run_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        title,
        description,
        time,
        reminderDate,
        frequency,
        customDays,
        category,
        enabled ? 1 : 0,
        browserPushEnabled ? 1 : 0,
        nextUtc ? toMysqlDateTime(nextUtc) : null,
        req.params.id,
        uid,
      ]
    );

    const [[row]] = await pool.execute('SELECT * FROM reminders WHERE id = ? AND user_id = ?', [
      req.params.id,
      uid,
    ]);
    await syncBuiltInToUserSettings(uid, row);

    res.json({ reminder: mapReminderRow(row) });
  } catch (err) {
    next(err);
  }
});

// Send an immediate test notification for a specific reminder card
router.post('/:id/test', async (req, res, next) => {
  try {
    const uid = req.user.uid;
    const [[rem]] = await pool.execute(
      'SELECT * FROM reminders WHERE id = ? AND user_id = ?',
      [req.params.id, uid]
    );
    if (!rem) return res.status(404).json({ error: 'Reminder not found.' });

    const settings = await getUserSettings(uid);
    const enriched = { ...rem, ...settings };
    const built = await buildReminderPayload(enriched, settings.timezone, new Date());

    const title = built.skipReason ? `Test · ${rem.title}` : built.title;
    const body = built.skipReason
      ? `${built.skipReason} (Test preview delivered to Notification Centre.)`
      : built.body;
    const type = built.type || (rem.type === 'custom' ? 'custom' : rem.type);
    const link = built.link || '/notifications';

    const notifId = `test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await pool.execute(
      `INSERT INTO notifications
       (id, user_id, title, body, type, is_read, delivery_status, reminder_id, link, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 'delivered', ?, ?, ?)`,
      [notifId, uid, title, body, type, rem.id, link, toMysqlDateTime(new Date())]
    );

    await logDeliveryAttempt({
      userId: uid,
      reminderId: rem.id,
      taskId: rem.task_id || null,
      channel: 'in_app',
      status: 'delivered',
      reason: 'Manual test notification triggered by user.',
    });

    let pushResult = { status: 'skipped_disabled', sentCount: 0, reason: 'Push notifications disabled.' };
    if (rem.browser_push_enabled && settings.browser_notifications_enabled) {
      pushResult = await sendPushToUser(uid, {
        title,
        body,
        link,
        data: { reminderId: rem.id, notificationId: notifId, isTest: '1' },
      });
      await logDeliveryAttempt({
        userId: uid,
        reminderId: rem.id,
        channel: 'fcm',
        status: pushResult.status === 'sent' ? 'delivered' : pushResult.status === 'failed' ? 'failed' : 'skipped',
        reason: pushResult.reason,
      });
    }

    await pool.execute('UPDATE notifications SET push_status = ? WHERE id = ?', [
      pushResult.status,
      notifId,
    ]);

    const [[notifRow]] = await pool.execute(
      'SELECT * FROM notifications WHERE id = ? AND user_id = ?',
      [notifId, uid]
    );

    res.status(201).json({
      notification: mapNotificationRow(notifRow),
      push: pushResult,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const [result] = await pool.execute(
      'DELETE FROM reminders WHERE id = ? AND user_id = ? AND built_in = 0',
      [req.params.id, req.user.uid]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Custom reminder not found.' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

export default router;
