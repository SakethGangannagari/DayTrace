import { Router } from 'express';
import { pool } from '../config/db.js';
import { ensureUserExists } from './bootstrap.js';
import { mapUserRow, mapSettingsRow } from '../utils/mappers.js';
import { cleanText, sanitizeRichText } from '../utils/sanitize.js';
import { parseDateStr, toMysqlDateTime } from '../utils/dateUtils.js';
import { computeNextRunUtc } from '../utils/reminderSchedule.js';

const router = Router();

router.get('/me', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const [[userRow]] = await pool.execute('SELECT * FROM users WHERE id = ?', [req.user.uid]);
    const [[settingsRow]] = await pool.execute('SELECT * FROM user_settings WHERE user_id = ?', [req.user.uid]);
    res.json({
      user: {
        ...mapUserRow(userRow, settingsRow),
        accessRole: req.user.accessRole || 'member',
        isAdmin: Boolean(req.user.isAdmin),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.put('/me', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const name = cleanText(req.body.name, 160);
    const role = cleanText(req.body.role, 120);
    const location = cleanText(req.body.location, 160);
    const bio = cleanText(req.body.bio, 1000);
    const avatarUrl = typeof req.body.avatarUrl === 'string' ? req.body.avatarUrl : undefined;

    if (avatarUrl !== undefined) {
      await pool.execute(
        `UPDATE users SET name = COALESCE(NULLIF(?, ''), name), role = ?, location = ?, bio = ?, avatar_url = ? WHERE id = ?`,
        [name, role, location, bio, avatarUrl, uid]
      );
    } else {
      await pool.execute(
        `UPDATE users SET name = COALESCE(NULLIF(?, ''), name), role = ?, location = ?, bio = ? WHERE id = ?`,
        [name, role, location, bio, uid]
      );
    }

    const [[userRow]] = await pool.execute('SELECT * FROM users WHERE id = ?', [uid]);
    const [[settingsRow]] = await pool.execute('SELECT * FROM user_settings WHERE user_id = ?', [uid]);
    res.json({
      user: {
        ...mapUserRow(userRow, settingsRow),
        accessRole: req.user.accessRole || 'member',
        isAdmin: Boolean(req.user.isAdmin),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.put('/me/preferences', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const [[current]] = await pool.execute('SELECT * FROM user_settings WHERE user_id = ?', [uid]);
    const merged = { ...mapSettingsRow(current), ...req.body };

    const validThemes = ['light', 'dark', 'system'];
    const theme = validThemes.includes(merged.theme) ? merged.theme : 'light';

    await pool.execute(
      `INSERT INTO user_settings (
        user_id, timezone, theme, hide_private_content, include_leap_day_on_feb28,
        daily_reminder_enabled, daily_reminder_time,
        on_this_day_reminder_enabled, on_this_day_reminder_time,
        pending_task_reminder_enabled, pending_task_reminder_time,
        browser_notifications_enabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        timezone = VALUES(timezone),
        theme = VALUES(theme),
        hide_private_content = VALUES(hide_private_content),
        include_leap_day_on_feb28 = VALUES(include_leap_day_on_feb28),
        daily_reminder_enabled = VALUES(daily_reminder_enabled),
        daily_reminder_time = VALUES(daily_reminder_time),
        on_this_day_reminder_enabled = VALUES(on_this_day_reminder_enabled),
        on_this_day_reminder_time = VALUES(on_this_day_reminder_time),
        pending_task_reminder_enabled = VALUES(pending_task_reminder_enabled),
        pending_task_reminder_time = VALUES(pending_task_reminder_time),
        browser_notifications_enabled = VALUES(browser_notifications_enabled)`,
      [
        uid,
        cleanText(merged.timezone, 64) || 'Asia/Kolkata',
        theme,
        merged.hidePrivateContentInNotifications ? 1 : 0,
        merged.includeLeapDayOnFeb28 ? 1 : 0,
        merged.dailyReminderEnabled ? 1 : 0,
        cleanText(merged.dailyReminderTime, 5) || '21:00',
        merged.onThisDayReminderEnabled ? 1 : 0,
        cleanText(merged.onThisDayReminderTime, 5) || '08:00',
        merged.pendingTaskReminderEnabled ? 1 : 0,
        cleanText(merged.pendingTaskReminderTime, 5) || '10:30',
        merged.browserNotificationsEnabled ? 1 : 0,
      ]
    );

    const [[updated]] = await pool.execute('SELECT * FROM user_settings WHERE user_id = ?', [uid]);
    // Reschedule all enabled reminders if timezone changed
    if (req.body.timezone && current?.timezone !== updated.timezone) {
      const [rems] = await pool.execute(
        'SELECT * FROM reminders WHERE user_id = ? AND enabled = 1',
        [uid]
      );
      for (const r of rems) {
        const nextUtc = computeNextRunUtc(
          {
            frequency: r.frequency,
            time: r.reminder_time,
            reminderDate: r.reminder_date ? String(r.reminder_date).slice(0, 10) : null,
            customDays: r.custom_days,
          },
          updated.timezone
        );
        await pool.execute('UPDATE reminders SET next_run_at = ? WHERE id = ?', [
          nextUtc ? toMysqlDateTime(nextUtc) : null,
          r.id,
        ]);
      }
    }
    res.json({ preferences: mapSettingsRow(updated) });
  } catch (err) {
    next(err);
  }
});

// Optional bulk import of preserved user-created local entries/tasks
router.post('/me/import', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const entries = Array.isArray(req.body.entries) ? req.body.entries : [];
    const tasks = Array.isArray(req.body.tasks) ? req.body.tasks : [];

    let importedEntries = 0;
    let importedTasks = 0;

    await conn.beginTransaction();

    for (const e of entries) {
      const parsed = parseDateStr(e.date);
      if (!parsed) continue;
      const id = cleanText(e.id, 64) || `ent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const title = cleanText(e.title || 'Untitled Entry', 200);
      const tags = Array.isArray(e.tags) ? e.tags : [];
      const status = e.status === 'draft' ? 'draft' : 'published';

      await conn.execute(
        `INSERT INTO diary_entries
         (id, user_id, title, entry_date, month_day, entry_year, category, mood, content_html,
          work_completed, pending_work, learned_today, personal_experiences, tomorrow_plan,
          tags_json, is_favorite, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           title = VALUES(title),
           content_html = VALUES(content_html),
           updated_at = CURRENT_TIMESTAMP`,
        [
          id,
          uid,
          title,
          parsed.dateStr,
          parsed.monthDay,
          parsed.year,
          cleanText(e.category || 'personal', 40),
          cleanText(e.mood || 'calm', 40),
          sanitizeRichText(e.contentHtml || ''),
          cleanText(e.workCompleted, 10000),
          cleanText(e.pendingWork, 10000),
          cleanText(e.learnedToday, 10000),
          cleanText(e.personalExperiences, 10000),
          cleanText(e.tomorrowPlan, 10000),
          JSON.stringify(tags),
          e.isFavorite ? 1 : 0,
          status,
        ]
      );
      importedEntries += 1;
    }

    for (const t of tasks) {
      const title = cleanText(t.title, 200);
      if (!title) continue;
      const id = cleanText(t.id, 64) || `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const status = ['pending', 'in_progress', 'completed', 'on_hold'].includes(t.status) ? t.status : 'pending';
      const priority = ['low', 'medium', 'high', 'urgent'].includes(t.priority) ? t.priority : 'medium';
      const due = parseDateStr(t.dueDate)?.dateStr || null;

      await conn.execute(
        `INSERT IGNORE INTO tasks
         (id, user_id, title, description, status, priority, due_date, category)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, uid, title, cleanText(t.description, 5000), status, priority, due, cleanText(t.category || 'work', 40)]
      );
      importedTasks += 1;
    }

    await conn.commit();
    res.json({ importedEntries, importedTasks });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

router.delete('/me', async (req, res, next) => {
  try {
    // ON DELETE CASCADE clears diary_entries, attachments, tasks, reminders, notifications, user_settings
    await pool.execute('DELETE FROM users WHERE id = ?', [req.user.uid]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
