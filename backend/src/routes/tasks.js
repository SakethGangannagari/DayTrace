import { Router } from 'express';
import { pool } from '../config/db.js';
import { ensureUserExists } from './bootstrap.js';
import { mapTaskRow } from '../utils/mappers.js';
import { cleanText } from '../utils/sanitize.js';
import { LOCKED_DATE_MESSAGE, isPastDate, parseDateStr, toMysqlDateTime } from '../utils/dateUtils.js';
import { computeTaskReminderSchedule } from '../utils/reminderSchedule.js';

const router = Router();
const VALID_STATUSES = ['pending', 'in_progress', 'completed', 'on_hold'];
const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const VALID_REMINDER_OPTIONS = ['none', 'at_start', '5m', '10m', '15m', '30m', '1h', '1d', 'custom'];

async function syncTaskReminder(uid, taskRow, tz) {
  const taskId = taskRow.id;
  // Always clear linked reminder when task is completed or has no reminder option
  if (taskRow.status === 'completed' || !taskRow.reminder_option || taskRow.reminder_option === 'none' || !taskRow.due_date) {
    await pool.execute('DELETE FROM reminders WHERE user_id = ? AND task_id = ?', [uid, taskId]);
    return;
  }

  const sched = computeTaskReminderSchedule(taskRow, tz);
  if (!sched) {
    await pool.execute('DELETE FROM reminders WHERE user_id = ? AND task_id = ?', [uid, taskId]);
    return;
  }

  const reminderId = `trem-${taskId}`;
  const isFuture = sched.utc.getTime() >= Date.now() - 30_000;
  const labelMap = {
    at_start: 'Starting now',
    '5m': 'Starting in 5 minutes',
    '10m': 'Starting in 10 minutes',
    '15m': 'Starting in 15 minutes',
    '30m': 'Starting in 30 minutes',
    '1h': 'Starting in 1 hour',
    '1d': 'Due tomorrow',
    custom: 'Scheduled reminder',
  };
  const desc = `${labelMap[taskRow.reminder_option] || 'Upcoming task'} · ${taskRow.title}`;

  await pool.execute(
    `INSERT INTO reminders
     (id, user_id, title, description, reminder_time, reminder_date, frequency, type, category,
      enabled, browser_push_enabled, built_in, task_id, next_run_at)
     VALUES (?, ?, ?, ?, ?, ?, 'Once', 'custom', 'tasks', ?, 1, 0, ?, ?)
     ON DUPLICATE KEY UPDATE
       title = VALUES(title),
       description = VALUES(description),
       reminder_time = VALUES(reminder_time),
       reminder_date = VALUES(reminder_date),
       enabled = VALUES(enabled),
       next_run_at = VALUES(next_run_at)`,
    [
      reminderId,
      uid,
      `Task: ${taskRow.title}`.slice(0, 160),
      desc.slice(0, 500),
      sched.hhmm,
      sched.dateStr,
      isFuture ? 1 : 0,
      taskId,
      isFuture ? toMysqlDateTime(sched.utc) : null,
    ]
  );
}

async function getUserTimezone(uid) {
  const [[row]] = await pool.execute('SELECT timezone FROM user_settings WHERE user_id = ?', [uid]);
  return row?.timezone || 'Asia/Kolkata';
}

function parseProgressValue(val) {
  if (val === undefined) return { provided: false, value: undefined };
  if (val === null || val === '') return { provided: true, value: null };
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { provided: true, invalid: true };
  }
  return { provided: true, value: Math.round(num) };
}

function parseTime24(val) {
  if (val === undefined) return { provided: false, value: undefined };
  if (val === null || String(val).trim() === '') return { provided: true, value: null };
  const s = String(val).trim();
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return { provided: true, invalid: true };
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return { provided: true, invalid: true };
  return { provided: true, value: `${m[1]}:${m[2]}:00`, short: `${m[1]}:${m[2]}` };
}

function minutesOf(timeStr) {
  if (!timeStr) return null;
  const m = /^(\d{2}):(\d{2})/.exec(String(timeStr));
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function synchronizeStatusAndProgress({
  requestedStatus,
  requestedProgress,
  existingStatus = 'pending',
  existingProgress = 0,
}) {
  let status = existingStatus;
  let progress = existingProgress;

  const hasStatus = requestedStatus !== undefined && VALID_STATUSES.includes(requestedStatus);
  const hasProgress = requestedProgress.provided && !requestedProgress.invalid;

  if (hasProgress && !hasStatus) {
    progress = requestedProgress.value;
    if (progress === 0) status = 'pending';
    else if (progress === 100) status = 'completed';
    else if (progress !== null) status = 'in_progress';
  } else if (hasStatus && !hasProgress) {
    status = requestedStatus;
    if (status === 'completed') progress = 100;
    else if (status === 'pending') progress = 0;
    // on_hold & in_progress retain existing progress (never invent!)
  } else if (hasStatus && hasProgress) {
    status = requestedStatus;
    progress = requestedProgress.value;
    if (status === 'completed') progress = 100;
    else if (status === 'pending') progress = 0;
    else if (status === 'in_progress' && progress === 0) progress = 0;
    else if (status === 'in_progress' && progress === 100) status = 'completed';
  }

  return { status, progress };
}

router.get('/', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const { date, from, to } = req.query;
    const clauses = ['user_id = ?'];
    const params = [req.user.uid];

    if (date && parseDateStr(String(date))) {
      clauses.push('due_date = ?');
      params.push(parseDateStr(String(date)).dateStr);
    } else {
      if (from && parseDateStr(String(from))) {
        clauses.push('due_date >= ?');
        params.push(parseDateStr(String(from)).dateStr);
      }
      if (to && parseDateStr(String(to))) {
        clauses.push('due_date <= ?');
        params.push(parseDateStr(String(to)).dateStr);
      }
    }

    const [rows] = await pool.execute(
      `SELECT * FROM tasks WHERE ${clauses.join(' AND ')}
       ORDER BY due_date ASC, (start_time IS NULL) ASC, start_time ASC, created_at DESC`,
      params
    );
    res.json({ tasks: rows.map(mapTaskRow) });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const title = cleanText(req.body.title, 200);
    if (!title) return res.status(400).json({ error: 'Task title is required.' });

    const progressParsed = parseProgressValue(req.body.progressPercentage);
    if (progressParsed.invalid) {
      return res.status(400).json({ error: 'progressPercentage must be between 0 and 100.' });
    }

    const reqStatus = VALID_STATUSES.includes(req.body.status) ? req.body.status : undefined;
    const { status, progress } = synchronizeStatusAndProgress({
      requestedStatus: reqStatus,
      requestedProgress: progressParsed,
      existingStatus: 'pending',
      existingProgress: reqStatus === 'completed' ? 100 : reqStatus === 'in_progress' ? null : 0,
    });

    const priority = VALID_PRIORITIES.includes(req.body.priority) ? req.body.priority : 'medium';

    let dueDate = null;
    if (req.body.dueDate !== undefined && req.body.dueDate !== null && String(req.body.dueDate).trim() !== '') {
      const parsedDue = parseDateStr(String(req.body.dueDate));
      if (!parsedDue) {
        return res.status(400).json({ error: 'Invalid due date. Expected a valid YYYY-MM-DD calendar date.' });
      }
      const tz = await getUserTimezone(req.user.uid);
      if (isPastDate(parsedDue.dateStr, tz)) {
        return res.status(403).json({ error: LOCKED_DATE_MESSAGE });
      }
      dueDate = parsedDue.dateStr;
    }

    const startParsed = parseTime24(req.body.startTime);
    const endParsed = parseTime24(req.body.endTime);
    if (startParsed.invalid) {
      return res.status(400).json({ error: 'Invalid start time. Expected HH:MM (24-hour).' });
    }
    if (endParsed.invalid) {
      return res.status(400).json({ error: 'Invalid end time. Expected HH:MM (24-hour).' });
    }
    const startTime = startParsed.provided ? startParsed.value : null;
    const endTime = endParsed.provided ? endParsed.value : null;
    if (startTime && endTime && minutesOf(endTime) <= minutesOf(startTime)) {
      return res.status(400).json({ error: 'End time must be later than start time.' });
    }

    const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const completedAt = status === 'completed' ? toMysqlDateTime(new Date()) : null;
    const reminderOption = VALID_REMINDER_OPTIONS.includes(req.body.reminderOption)
      ? req.body.reminderOption
      : 'none';
    const customRemParsed = parseTime24(req.body.reminderCustomTime);
    if (customRemParsed.invalid) {
      return res.status(400).json({ error: 'Invalid reminder custom time. Expected HH:MM (24-hour).' });
    }
    const reminderCustomTime =
      reminderOption === 'custom' && customRemParsed.provided ? customRemParsed.value : null;

    await pool.execute(
      `INSERT INTO tasks (id, user_id, title, description, status, progress_percentage, priority, due_date, start_time, end_time, reminder_option, reminder_custom_time, category, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        req.user.uid,
        title,
        cleanText(req.body.description, 5000),
        status,
        progress,
        priority,
        dueDate,
        startTime,
        endTime,
        reminderOption,
        reminderCustomTime,
        cleanText(req.body.category || 'work', 40),
        completedAt,
      ]
    );

    const [[row]] = await pool.execute('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [
      id,
      req.user.uid,
    ]);
    const tz = await getUserTimezone(req.user.uid);
    await syncTaskReminder(req.user.uid, row, tz);
    res.status(201).json({ task: mapTaskRow(row) });
  } catch (err) {
    next(err);
  }
});

async function updateTaskHandler(req, res, next) {
  try {
    const uid = req.user.uid;
    const [[existing]] = await pool.execute('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [
      req.params.id,
      uid,
    ]);
    if (!existing) return res.status(404).json({ error: 'Task not found.' });

    const tz = await getUserTimezone(uid);
    // Reject edits to any historical past-date task
    if (existing.due_date && isPastDate(String(existing.due_date).slice(0, 10), tz)) {
      return res.status(403).json({ error: LOCKED_DATE_MESSAGE });
    }

    const progressParsed = parseProgressValue(req.body.progressPercentage);
    if (progressParsed.invalid) {
      return res.status(400).json({ error: 'progressPercentage must be between 0 and 100.' });
    }

    const reqStatus =
      req.body.status !== undefined && VALID_STATUSES.includes(req.body.status)
        ? req.body.status
        : undefined;

    const { status, progress } = synchronizeStatusAndProgress({
      requestedStatus: reqStatus,
      requestedProgress: progressParsed,
      existingStatus: existing.status,
      existingProgress:
        existing.progress_percentage === null || existing.progress_percentage === undefined
          ? null
          : Number(existing.progress_percentage),
    });

    const title =
      req.body.title !== undefined ? cleanText(req.body.title, 200) : existing.title;
    const description =
      req.body.description !== undefined
        ? cleanText(req.body.description, 5000)
        : existing.description;
    const priority = VALID_PRIORITIES.includes(req.body.priority)
      ? req.body.priority
      : existing.priority;

    let dueDate = existing.due_date;
    if (req.body.dueDate !== undefined) {
      if (req.body.dueDate === null || String(req.body.dueDate).trim() === '') {
        dueDate = null;
      } else {
        const parsedDue = parseDateStr(String(req.body.dueDate));
        if (!parsedDue) {
          return res.status(400).json({ error: 'Invalid due date. Expected a valid YYYY-MM-DD calendar date.' });
        }
        if (isPastDate(parsedDue.dateStr, tz)) {
          return res.status(403).json({ error: LOCKED_DATE_MESSAGE });
        }
        dueDate = parsedDue.dateStr;
      }
    }

    const startParsed = parseTime24(req.body.startTime);
    const endParsed = parseTime24(req.body.endTime);
    if (startParsed.invalid) {
      return res.status(400).json({ error: 'Invalid start time. Expected HH:MM (24-hour).' });
    }
    if (endParsed.invalid) {
      return res.status(400).json({ error: 'Invalid end time. Expected HH:MM (24-hour).' });
    }
    const startTime = startParsed.provided ? startParsed.value : existing.start_time;
    const endTime = endParsed.provided ? endParsed.value : existing.end_time;
    if (startTime && endTime && minutesOf(endTime) <= minutesOf(startTime)) {
      return res.status(400).json({ error: 'End time must be later than start time.' });
    }

    const category =
      req.body.category !== undefined ? cleanText(req.body.category, 40) : existing.category;

    const reminderOption =
      req.body.reminderOption !== undefined && VALID_REMINDER_OPTIONS.includes(req.body.reminderOption)
        ? req.body.reminderOption
        : existing.reminder_option || 'none';
    const customRemParsed = parseTime24(req.body.reminderCustomTime);
    if (customRemParsed.invalid) {
      return res.status(400).json({ error: 'Invalid reminder custom time. Expected HH:MM (24-hour).' });
    }
    const reminderCustomTime =
      reminderOption === 'custom'
        ? customRemParsed.provided
          ? customRemParsed.value
          : existing.reminder_custom_time
        : null;

    let completedAt = existing.completed_at;
    if (status === 'completed' && !existing.completed_at) {
      completedAt = toMysqlDateTime(new Date());
    } else if (status !== 'completed') {
      completedAt = null;
    }

    await pool.execute(
      `UPDATE tasks
       SET title = ?, description = ?, status = ?, progress_percentage = ?, priority = ?, due_date = ?, start_time = ?, end_time = ?, reminder_option = ?, reminder_custom_time = ?, category = ?, completed_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        title,
        description,
        status,
        progress,
        priority,
        dueDate,
        startTime,
        endTime,
        reminderOption,
        reminderCustomTime,
        category,
        completedAt,
        req.params.id,
        uid,
      ]
    );

    const [[row]] = await pool.execute('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [
      req.params.id,
      uid,
    ]);
    await syncTaskReminder(uid, row, tz);
    res.json({ task: mapTaskRow(row) });
  } catch (err) {
    next(err);
  }
}

router.put('/:id', updateTaskHandler);
router.patch('/:id', updateTaskHandler);

router.delete('/:id', async (req, res, next) => {
  try {
    const [[existing]] = await pool.execute(
      'SELECT id, due_date FROM tasks WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.uid]
    );
    if (!existing) return res.status(404).json({ error: 'Task not found.' });

    const tz = await getUserTimezone(req.user.uid);
    if (existing.due_date && isPastDate(String(existing.due_date).slice(0, 10), tz)) {
      return res.status(403).json({ error: LOCKED_DATE_MESSAGE });
    }

    await pool.execute('DELETE FROM reminders WHERE user_id = ? AND task_id = ?', [
      req.user.uid,
      req.params.id,
    ]);
    await pool.execute('DELETE FROM tasks WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user.uid,
    ]);
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

export default router;
