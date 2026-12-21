import { Router } from 'express';
import { pool } from '../config/db.js';
import { ensureUserExists } from './bootstrap.js';
import { mapAttachmentRow, mapEntryRow } from '../utils/mappers.js';
import { cleanText, sanitizeRichText } from '../utils/sanitize.js';
import {
  LOCKED_DATE_MESSAGE,
  getNowPartsInTimezone,
  isLeapYear,
  isPastDate,
  parseDateStr,
} from '../utils/dateUtils.js';

const router = Router();

async function hydrateEntries(uid, rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const [attRows] = await pool.execute(
    `SELECT * FROM attachments WHERE user_id = ? AND entry_id IN (${placeholders}) ORDER BY created_at ASC`,
    [uid, ...ids]
  );
  const map = new Map();
  for (const a of attRows) {
    const mapped = mapAttachmentRow(a);
    if (!map.has(mapped.entryId)) map.set(mapped.entryId, []);
    map.get(mapped.entryId).push(mapped);
  }
  return rows.map((r) => mapEntryRow(r, map.get(r.id) || []));
}

// GET /api/entries (supports search/filter query params)
router.get('/', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const { category, mood, from, to, favorite, status, q } = req.query;

    const clauses = ['user_id = ?'];
    const params = [uid];

    if (category && category !== 'all') {
      clauses.push('category = ?');
      params.push(String(category));
    }
    if (mood && mood !== 'all') {
      clauses.push('mood = ?');
      params.push(String(mood));
    }
    if (status && ['draft', 'published'].includes(status)) {
      clauses.push('status = ?');
      params.push(status);
    }
    if (favorite === 'true' || favorite === '1') {
      clauses.push('is_favorite = 1');
    }
    if (from && parseDateStr(from)) {
      clauses.push('entry_date >= ?');
      params.push(parseDateStr(from).dateStr);
    }
    if (to && parseDateStr(to)) {
      clauses.push('entry_date <= ?');
      params.push(parseDateStr(to).dateStr);
    }
    if (q && String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      clauses.push(
        '(title LIKE ? OR content_html LIKE ? OR work_completed LIKE ? OR learned_today LIKE ? OR CAST(tags_json AS CHAR) LIKE ?)'
      );
      params.push(like, like, like, like, like);
    }

    const [rows] = await pool.execute(
      `SELECT * FROM diary_entries WHERE ${clauses.join(' AND ')} ORDER BY entry_date DESC, created_at DESC`,
      params
    );

    res.json({ entries: await hydrateEntries(uid, rows) });
  } catch (err) {
    next(err);
  }
});

// GET /api/entries/on-this-day?date=YYYY-MM-DD&includeLeapDay=true
router.get('/on-this-day', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const [[settings]] = await pool.execute('SELECT timezone, include_leap_day_on_feb28 FROM user_settings WHERE user_id = ?', [uid]);
    const tz = settings?.timezone || 'Asia/Kolkata';
    const defaultLeapFallback = settings ? Boolean(settings.include_leap_day_on_feb28) : true;

    const targetDateStr = req.query.date
      ? String(req.query.date)
      : getNowPartsInTimezone(tz).dateStr;
    const parsed = parseDateStr(targetDateStr);
    if (!parsed) {
      return res.status(400).json({ error: 'Invalid date parameter. Expected YYYY-MM-DD.' });
    }

    const includeLeapDay =
      req.query.includeLeapDay !== undefined
        ? req.query.includeLeapDay === 'true'
        : defaultLeapFallback;
    const useLeapFallback =
      includeLeapDay && !isLeapYear(parsed.year) && parsed.monthDay === '02-28';

    let rows;
    if (useLeapFallback) {
      [rows] = await pool.execute(
        `SELECT * FROM diary_entries
         WHERE user_id = ?
           AND status = 'published'
           AND entry_year < ?
           AND month_day IN ('02-28', '02-29')
         ORDER BY entry_year DESC, entry_date DESC, created_at DESC`,
        [uid, parsed.year]
      );
    } else {
      [rows] = await pool.execute(
        `SELECT * FROM diary_entries
         WHERE user_id = ?
           AND status = 'published'
           AND entry_year < ?
           AND month_day = ?
         ORDER BY entry_year DESC, entry_date DESC, created_at DESC`,
        [uid, parsed.year, parsed.monthDay]
      );
    }

    const hydrated = await hydrateEntries(uid, rows);
    res.json({
      targetDate: parsed.dateStr,
      monthDay: parsed.monthDay,
      timezone: tz,
      leapDayFallbackActive: useLeapFallback,
      entries: hydrated,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/entries/:id
router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT * FROM diary_entries WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.uid]
    );
    if (!rows.length) return res.status(404).json({ error: 'Diary entry not found.' });
    const [entry] = await hydrateEntries(req.user.uid, rows);
    res.json({ entry });
  } catch (err) {
    next(err);
  }
});

async function getUserTimezone(uid) {
  const [[row]] = await pool.execute('SELECT timezone FROM user_settings WHERE user_id = ?', [uid]);
  return row?.timezone || 'Asia/Kolkata';
}

async function saveEntryWithAttachments(uid, id, body) {
  const parsed = parseDateStr(body.date);
  if (!parsed) {
    const err = new Error('Invalid entry date. Expected YYYY-MM-DD.');
    err.status = 400;
    throw err;
  }

  const tz = await getUserTimezone(uid);
  if (isPastDate(parsed.dateStr, tz)) {
    const err = new Error(LOCKED_DATE_MESSAGE);
    err.status = 403;
    throw err;
  }

  const title = cleanText(body.title || 'Untitled Draft', 200) || 'Untitled Draft';
  const category = cleanText(body.category || 'personal', 40);
  const mood = cleanText(body.mood || 'calm', 40);
  const status = body.status === 'draft' ? 'draft' : 'published';
  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => cleanText(t, 40)).filter(Boolean)
    : [];
  const photos = Array.isArray(body.photos) ? body.photos : [];
  const safeHtml = sanitizeRichText(body.contentHtml || '');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Prevent modifying another user's entry OR any locked past-date entry
    const [ownerCheck] = await conn.execute(
      'SELECT user_id, entry_date FROM diary_entries WHERE id = ?',
      [id]
    );
    if (ownerCheck.length > 0) {
      if (ownerCheck[0].user_id !== uid) {
        const err = new Error('Forbidden: cannot modify another user’s diary entry.');
        err.status = 403;
        throw err;
      }
      if (isPastDate(String(ownerCheck[0].entry_date).slice(0, 10), tz)) {
        const err = new Error(LOCKED_DATE_MESSAGE);
        err.status = 403;
        throw err;
      }
    }

    await conn.execute(
      `INSERT INTO diary_entries
       (id, user_id, title, entry_date, month_day, entry_year, category, mood, content_html,
        work_completed, pending_work, learned_today, personal_experiences, tomorrow_plan,
        tags_json, is_favorite, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         title = VALUES(title),
         entry_date = VALUES(entry_date),
         month_day = VALUES(month_day),
         entry_year = VALUES(entry_year),
         category = VALUES(category),
         mood = VALUES(mood),
         content_html = VALUES(content_html),
         work_completed = VALUES(work_completed),
         pending_work = VALUES(pending_work),
         learned_today = VALUES(learned_today),
         personal_experiences = VALUES(personal_experiences),
         tomorrow_plan = VALUES(tomorrow_plan),
         tags_json = VALUES(tags_json),
         is_favorite = VALUES(is_favorite),
         status = VALUES(status),
         updated_at = CURRENT_TIMESTAMP`,
      [
        id,
        uid,
        title,
        parsed.dateStr,
        parsed.monthDay,
        parsed.year,
        category,
        mood,
        safeHtml,
        cleanText(body.workCompleted, 10000),
        cleanText(body.pendingWork, 10000),
        cleanText(body.learnedToday, 10000),
        cleanText(body.personalExperiences, 10000),
        cleanText(body.tomorrowPlan, 10000),
        JSON.stringify(tags),
        body.isFavorite ? 1 : 0,
        status,
      ]
    );

    // Sync attachments for this entry
    await conn.execute('DELETE FROM attachments WHERE entry_id = ? AND user_id = ?', [id, uid]);
    for (const p of photos) {
      if (!p?.url) continue;
      const attId = cleanText(p.id, 64) || `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await conn.execute(
        `INSERT INTO attachments (id, entry_id, user_id, url, caption, mime_type, file_size)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          attId,
          id,
          uid,
          String(p.url),
          cleanText(p.caption, 255),
          cleanText(p.mimeType || 'image/jpeg', 100),
          Number(p.fileSize) || 0,
        ]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  const [[savedRow]] = await pool.execute(
    'SELECT * FROM diary_entries WHERE id = ? AND user_id = ?',
    [id, uid]
  );
  const [hydrated] = await hydrateEntries(uid, savedRow ? [savedRow] : []);
  return hydrated;
}

// POST /api/entries (create or autosave upsert)
router.post('/', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const id =
      cleanText(req.body.id, 64) ||
      `ent-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const entry = await saveEntryWithAttachments(req.user.uid, id, req.body);
    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
});

// PUT /api/entries/:id
router.put('/:id', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const entry = await saveEntryWithAttachments(req.user.uid, req.params.id, req.body);
    res.json({ entry });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/entries/:id/favorite
router.patch('/:id/favorite', async (req, res, next) => {
  try {
    const val = req.body.isFavorite ? 1 : 0;
    const [result] = await pool.execute(
      'UPDATE diary_entries SET is_favorite = ? WHERE id = ? AND user_id = ?',
      [val, req.params.id, req.user.uid]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Diary entry not found.' });
    res.json({ id: req.params.id, isFavorite: Boolean(val) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/entries/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const [[existing]] = await pool.execute(
      'SELECT id, entry_date FROM diary_entries WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.uid]
    );
    if (!existing) return res.status(404).json({ error: 'Diary entry not found.' });

    const tz = await getUserTimezone(req.user.uid);
    if (isPastDate(String(existing.entry_date).slice(0, 10), tz)) {
      return res.status(403).json({ error: LOCKED_DATE_MESSAGE });
    }

    await pool.execute(
      'DELETE FROM diary_entries WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.uid]
    );
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

export default router;
