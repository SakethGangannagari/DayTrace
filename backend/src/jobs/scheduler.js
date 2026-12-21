import cron from 'node-cron';
import { pool } from '../config/db.js';
import {
  fromMysqlDateTime,
  getNowPartsInTimezone,
  isLeapYear,
  toMysqlDateTime,
} from '../utils/dateUtils.js';
import { computeNextRunUtc } from '../utils/reminderSchedule.js';
import { logDeliveryAttempt, sendPushToUser } from '../services/pushService.js';

let running = false;

/**
 * Resolves the notification payload for a reminder right before delivery.
 * Returns `{ skipReason }` if the reminder should NOT fire right now.
 */
export async function buildReminderPayload(rem, tz, now = new Date()) {
  const parts = getNowPartsInTimezone(tz, now);

  if (rem.type === 'daily_diary') {
    const [[writtenRow]] = await pool.execute(
      `SELECT COUNT(*) AS cnt FROM diary_entries
       WHERE user_id = ? AND entry_date = ? AND status = 'published'`,
      [rem.user_id, parts.dateStr]
    );
    if (Number(writtenRow?.cnt || 0) > 0) {
      return { skipReason: 'Today’s diary entry has already been written.' };
    }
    return {
      title: 'Daily Diary Reminder',
      body: rem.description || 'How was your day? Take a moment to record it.',
      type: 'daily_diary',
      link: '/write',
    };
  }

  if (rem.type === 'on_this_day') {
    const useLeap =
      Boolean(rem.include_leap_day_on_feb28) &&
      !isLeapYear(parts.year) &&
      parts.monthDay === '02-28';
    const [[countRow]] = useLeap
      ? await pool.execute(
          `SELECT COUNT(*) AS cnt, MAX(title) AS sample_title
           FROM diary_entries
           WHERE user_id = ? AND status = 'published' AND entry_year < ? AND month_day IN ('02-28', '02-29')`,
          [rem.user_id, parts.year]
        )
      : await pool.execute(
          `SELECT COUNT(*) AS cnt, MAX(title) AS sample_title
           FROM diary_entries
           WHERE user_id = ? AND status = 'published' AND entry_year < ? AND month_day = ?`,
          [rem.user_id, parts.year, parts.monthDay]
        );
    const count = Number(countRow?.cnt || 0);
    if (count === 0) {
      return { skipReason: 'No previous-year memories match today.' };
    }
    return {
      title: 'On This Day Memories',
      body: rem.hide_private_content
        ? `You have ${count} ${count === 1 ? 'memory' : 'memories'} from this day in previous years.`
        : `You have ${count} ${count === 1 ? 'memory' : 'memories'} from this day in previous years, including "${countRow.sample_title}".`,
      type: 'on_this_day',
      link: '/on-this-day',
    };
  }

  if (rem.type === 'pending_tasks') {
    const [[taskRow]] = await pool.execute(
      `SELECT COUNT(*) AS cnt FROM tasks
       WHERE user_id = ? AND status IN ('pending', 'in_progress')
         AND (due_date IS NULL OR due_date <= ?)`,
      [rem.user_id, parts.dateStr]
    );
    const pending = Number(taskRow?.cnt || 0);
    if (pending === 0) {
      return { skipReason: 'No unfinished tasks due today.' };
    }
    return {
      title: 'Pending Tasks Reminder',
      body: `You have ${pending} unfinished ${pending === 1 ? 'task' : 'tasks'} today.`,
      type: 'pending_tasks',
      link: '/tasks',
    };
  }

  // Task-specific reminder
  if (rem.task_id) {
    const [[taskRow]] = await pool.execute(
      'SELECT id, title, status, due_date, start_time FROM tasks WHERE id = ? AND user_id = ?',
      [rem.task_id, rem.user_id]
    );
    if (!taskRow || taskRow.status === 'completed') {
      return { skipReason: 'Linked task is completed or removed.', disableReminder: true };
    }
    return {
      title: rem.title || `Task: ${taskRow.title}`,
      body: rem.description || `Scheduled task reminder for "${taskRow.title}".`,
      type: 'pending_tasks',
      link: '/tasks',
    };
  }

  // Custom reminder
  const cat = rem.category || 'custom';
  const typeMap = {
    on_this_day: 'on_this_day',
    diary: 'daily_diary',
    tasks: 'pending_tasks',
  };
  const linkMap = {
    on_this_day: '/on-this-day',
    diary: '/write',
    tasks: '/tasks',
  };
  return {
    title: rem.title,
    body: rem.description || 'Scheduled reminder from DayTrace.',
    type: typeMap[cat] || 'custom',
    link: linkMap[cat] || '/notifications',
  };
}

/**
 * Re-surfaces any snoozed notifications whose snoozed_until has elapsed.
 */
async function processSnoozedNotifications(nowMysql) {
  const [rows] = await pool.execute(
    `SELECT id, user_id, title, body, link
     FROM notifications
     WHERE snoozed_until IS NOT NULL AND snoozed_until <= ?`,
    [nowMysql]
  );
  for (const row of rows) {
    await pool.execute(
      `UPDATE notifications
       SET snoozed_until = NULL, delivery_status = 'delivered', is_read = 0, created_at = ?
       WHERE id = ? AND user_id = ?`,
      [nowMysql, row.id, row.user_id]
    );
    await sendPushToUser(row.user_id, {
      title: `Snoozed: ${row.title}`,
      body: row.body,
      link: row.link || '/notifications',
      data: { notificationId: row.id },
    }).catch(() => {});
  }
}

/**
 * Persistent server-side reminder tick:
 * 1. Handles snoozed notification wake-ups.
 * 2. Finds all enabled reminders whose persisted next_run_at <= NOW() (survives restarts!).
 * 3. Backfills next_run_at for any enabled reminder missing one.
 * 4. Deduplicates strictly via UNIQUE KEY (user_id, dedupe_key).
 * 5. Sends optional FCM push & records delivery attempt logs.
 */
export async function runScheduledTick(now = new Date()) {
  if (running) return;
  running = true;
  const nowMysql = toMysqlDateTime(now);

  try {
    // 0. Wake snoozed notifications
    await processSnoozedNotifications(nowMysql);

    // 1. Backfill any enabled reminders missing next_run_at
    const [unscheduled] = await pool.execute(
      `SELECT r.*, COALESCE(s.timezone, 'Asia/Kolkata') AS timezone
       FROM reminders r
       LEFT JOIN user_settings s ON s.user_id = r.user_id
       WHERE r.enabled = 1 AND r.next_run_at IS NULL AND r.frequency != 'Once'`
    );
    for (const r of unscheduled) {
      const nextUtc = computeNextRunUtc(
        {
          frequency: r.frequency,
          time: r.reminder_time,
          reminderDate: r.reminder_date ? String(r.reminder_date).slice(0, 10) : null,
          customDays: r.custom_days,
        },
        r.timezone,
        now
      );
      if (nextUtc) {
        await pool.execute('UPDATE reminders SET next_run_at = ? WHERE id = ?', [
          toMysqlDateTime(nextUtc),
          r.id,
        ]);
      }
    }

    // 2. Load all due enabled reminders
    const [dueRows] = await pool.execute(
      `SELECT r.*,
              COALESCE(s.timezone, 'Asia/Kolkata') AS timezone,
              COALESCE(s.hide_private_content, 1) AS hide_private_content,
              COALESCE(s.include_leap_day_on_feb28, 1) AS include_leap_day_on_feb28,
              COALESCE(s.browser_notifications_enabled, 0) AS browser_notifications_enabled
       FROM reminders r
       LEFT JOIN user_settings s ON s.user_id = r.user_id
       WHERE r.enabled = 1 AND r.next_run_at IS NOT NULL AND r.next_run_at <= ?`,
      [nowMysql]
    );

    for (const rem of dueRows) {
      const tz = rem.timezone || 'Asia/Kolkata';
      const scheduledIso = fromMysqlDateTime(rem.next_run_at) || now.toISOString();
      const scheduledMysql = toMysqlDateTime(scheduledIso);
      const isOnce = rem.frequency === 'Once';

      // Always advance next_run_at cleanly first so restarts/retries never double-queue
      const nextUtc = isOnce
        ? null
        : computeNextRunUtc(
            {
              frequency: rem.frequency,
              time: rem.reminder_time,
              reminderDate: rem.reminder_date ? String(rem.reminder_date).slice(0, 10) : null,
              customDays: rem.custom_days,
            },
            tz,
            now
          );

      // Build dynamic payload (skips if diary already written, 0 memories, 0 tasks, or completed task)
      const payload = await buildReminderPayload(rem, tz, now);
      if (payload.skipReason) {
        await pool.execute(
          `UPDATE reminders
           SET last_run_at = ?, last_status = 'skipped', next_run_at = ?, enabled = ?
           WHERE id = ? AND user_id = ?`,
          [
            nowMysql,
            nextUtc ? toMysqlDateTime(nextUtc) : null,
            payload.disableReminder || isOnce ? 0 : rem.enabled,
            rem.id,
            rem.user_id,
          ]
        );
        await logDeliveryAttempt({
          userId: rem.user_id,
          reminderId: rem.id,
          taskId: rem.task_id || null,
          scheduledFor: scheduledMysql,
          channel: 'in_app',
          status: 'skipped',
          reason: payload.skipReason,
        });
        continue;
      }

      // Deterministic dedupe key per reminder & scheduled minute
      const slotKey = scheduledMysql.replace(/[^0-9]/g, '').slice(0, 12);
      const dedupeKey = `rem:${rem.id}:${slotKey}`;
      const notifId = `sch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const [insertResult] = await pool.execute(
        `INSERT IGNORE INTO notifications
         (id, user_id, title, body, type, is_read, delivery_status, reminder_id, push_status, dedupe_key, link, created_at)
         VALUES (?, ?, ?, ?, ?, 0, 'delivered', ?, NULL, ?, ?, ?)`,
        [
          notifId,
          rem.user_id,
          payload.title,
          payload.body,
          payload.type,
          rem.id,
          dedupeKey,
          payload.link,
          nowMysql,
        ]
      );

      if (insertResult.affectedRows === 0) {
        await logDeliveryAttempt({
          userId: rem.user_id,
          reminderId: rem.id,
          taskId: rem.task_id || null,
          scheduledFor: scheduledMysql,
          channel: 'in_app',
          status: 'duplicate',
          reason: 'Duplicate prevented by unique schedule key.',
        });
      } else {
        await logDeliveryAttempt({
          userId: rem.user_id,
          reminderId: rem.id,
          taskId: rem.task_id || null,
          scheduledFor: scheduledMysql,
          channel: 'in_app',
          status: 'delivered',
          reason: 'Delivered to Notification Centre.',
        });

        // Attempt optional FCM push delivery
        let pushResult = { status: 'skipped_disabled', reason: 'Push disabled on reminder or account.' };
        if (rem.browser_push_enabled && rem.browser_notifications_enabled) {
          pushResult = await sendPushToUser(rem.user_id, {
            title: payload.title,
            body: payload.body,
            link: payload.link,
            data: { reminderId: rem.id, notificationId: notifId },
          });
          await logDeliveryAttempt({
            userId: rem.user_id,
            reminderId: rem.id,
            taskId: rem.task_id || null,
            scheduledFor: scheduledMysql,
            channel: 'fcm',
            status: pushResult.status === 'sent' ? 'delivered' : pushResult.status === 'failed' ? 'failed' : 'skipped',
            reason: pushResult.reason,
          });
        }
        await pool.execute('UPDATE notifications SET push_status = ? WHERE id = ?', [
          pushResult.status,
          notifId,
        ]);
      }

      await pool.execute(
        `UPDATE reminders
         SET last_run_at = ?, last_status = 'sent', next_run_at = ?, enabled = ?
         WHERE id = ? AND user_id = ?`,
        [
          nowMysql,
          nextUtc ? toMysqlDateTime(nextUtc) : null,
          isOnce ? 0 : 1,
          rem.id,
          rem.user_id,
        ]
      );
    }
  } catch (err) {
    console.warn('[scheduler] tick skipped:', err.code || err.message);
  } finally {
    running = false;
  }
}

export function startScheduler() {
  // Run a catch-up tick shortly after startup to recover missed reminders after restart
  setTimeout(() => {
    runScheduledTick().catch(() => {});
  }, 4000);
  // Check every 30 seconds for crisp minute-accurate delivery
  return cron.schedule('*/30 * * * * *', () => runScheduledTick(), { scheduled: true });
}
