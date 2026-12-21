import { Router } from 'express';
import { pool } from '../config/db.js';
import { ensureUserExists } from './bootstrap.js';
import { mapAttachmentRow, mapEntryRow, mapTaskRow } from '../utils/mappers.js';
import { parseDateStr } from '../utils/dateUtils.js';

const router = Router();

function tokenizeQuery(rawQ = '') {
  const cleaned = String(rawQ || '').trim();
  if (!cleaned) return [];
  return cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 8);
}

function normalizeDateToken(token) {
  // Match DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY -> YYYY-MM-DD
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(token);
  if (dmy) {
    const iso = `${dmy[3]}-${String(Number(dmy[2])).padStart(2, '0')}-${String(Number(dmy[1])).padStart(2, '0')}`;
    if (parseDateStr(iso)) return iso;
  }
  const iso = parseDateStr(token);
  return iso ? iso.dateStr : null;
}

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

// GET /api/search
router.get('/', async (req, res) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const {
      q = '',
      type = 'all',
      category = 'all',
      mood = 'all',
      from = '',
      to = '',
      favorite = '',
      hasPhotos = '',
      sort = 'newest',
    } = req.query;

    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(String(req.query.limit || '24'), 10) || 24)
    );
    const offset = (page - 1) * limit;

    const fromParsed = from ? parseDateStr(String(from)) : null;
    const toParsed = to ? parseDateStr(String(to)) : null;

    if (from && !fromParsed) {
      return res.status(400).json({ error: 'Invalid From Date. Expected YYYY-MM-DD.' });
    }
    if (to && !toParsed) {
      return res.status(400).json({ error: 'Invalid To Date. Expected YYYY-MM-DD.' });
    }
    if (fromParsed && toParsed && fromParsed.dateStr > toParsed.dateStr) {
      return res.status(400).json({ error: 'From Date cannot be later than To Date.' });
    }

    const tokens = tokenizeQuery(q);
    const includeEntries = type === 'all' || type === 'entries';
    const includeTasks = type === 'all' || type === 'tasks';

    // Total records belonging to this user (distinguishes "No records created yet" vs "No matches")
    const [[[entryTotalRow]], [[taskTotalRow]]] = await Promise.all([
      pool.execute('SELECT COUNT(*) AS cnt FROM diary_entries WHERE user_id = ?', [uid]),
      pool.execute('SELECT COUNT(*) AS cnt FROM tasks WHERE user_id = ?', [uid]),
    ]);
    const userTotalEntries = Number(entryTotalRow?.cnt || 0);
    const userTotalTasks = Number(taskTotalRow?.cnt || 0);

    let entries = [];
    let entriesCount = 0;
    let tasks = [];
    let tasksCount = 0;

    // === Diary Entries Search ===
    if (includeEntries) {
      const eClauses = ['e.user_id = ?'];
      const eParams = [uid];

      if (category && category !== 'all') {
        eClauses.push('e.category = ?');
        eParams.push(String(category));
      }
      if (mood && mood !== 'all') {
        eClauses.push('e.mood = ?');
        eParams.push(String(mood));
      }
      if (favorite === 'true' || favorite === '1') {
        eClauses.push('e.is_favorite = 1');
      }
      if (hasPhotos === 'true' || hasPhotos === '1') {
        eClauses.push(
          'EXISTS (SELECT 1 FROM attachments ap WHERE ap.entry_id = e.id AND ap.user_id = ?)'
        );
        eParams.push(uid);
      }
      if (fromParsed) {
        eClauses.push('e.entry_date >= ?');
        eParams.push(fromParsed.dateStr);
      }
      if (toParsed) {
        eClauses.push('e.entry_date <= ?');
        eParams.push(toParsed.dateStr);
      }

      for (const token of tokens) {
        const like = `%${token.toLowerCase()}%`;
        const dateIso = normalizeDateToken(token);
        const tokenParts = [
          'LOWER(COALESCE(e.title, \'\')) LIKE ?',
          'LOWER(COALESCE(e.content_html, \'\')) LIKE ?',
          'LOWER(COALESCE(e.work_completed, \'\')) LIKE ?',
          'LOWER(COALESCE(e.pending_work, \'\')) LIKE ?',
          'LOWER(COALESCE(e.learned_today, \'\')) LIKE ?',
          'LOWER(COALESCE(e.personal_experiences, \'\')) LIKE ?',
          'LOWER(COALESCE(e.tomorrow_plan, \'\')) LIKE ?',
          'LOWER(COALESCE(e.category, \'\')) LIKE ?',
          'LOWER(COALESCE(e.mood, \'\')) LIKE ?',
          'LOWER(COALESCE(CAST(e.tags_json AS CHAR), \'\')) LIKE ?',
          'LOWER(DATE_FORMAT(e.entry_date, \'%d-%m-%Y\')) LIKE ?',
          'LOWER(DATE_FORMAT(e.entry_date, \'%d %M %Y\')) LIKE ?',
          'LOWER(DATE_FORMAT(e.entry_date, \'%Y-%m-%d\')) LIKE ?',
          'EXISTS (SELECT 1 FROM attachments ax WHERE ax.entry_id = e.id AND ax.user_id = ? AND LOWER(COALESCE(ax.caption, \'\')) LIKE ?)',
        ];
        eParams.push(
          like, like, like, like, like, like, like, like, like, like,
          like, like, like, uid, like
        );
        if (dateIso) {
          tokenParts.push('e.entry_date = ?');
          eParams.push(dateIso);
        }
        eClauses.push(`(${tokenParts.join(' OR ')})`);
      }

      const eWhere = eClauses.join(' AND ');
      const eOrder =
        sort === 'oldest'
          ? 'e.entry_date ASC, e.created_at ASC'
          : sort === 'title'
          ? 'LOWER(e.title) ASC, e.entry_date DESC'
          : 'e.entry_date DESC, e.created_at DESC';

      const [[eCountRow]] = await pool.execute(
        `SELECT COUNT(*) AS cnt FROM diary_entries e WHERE ${eWhere}`,
        eParams
      );
      entriesCount = Number(eCountRow?.cnt || 0);

      const [eRows] = await pool.execute(
        `SELECT e.* FROM diary_entries e WHERE ${eWhere} ORDER BY ${eOrder} LIMIT ${limit} OFFSET ${offset}`,
        eParams
      );
      entries = await hydrateEntries(uid, eRows);
    }

    // === Tasks Search ===
    // Skip tasks only when mood / favourite / hasPhotos entry-specific filters are active
    const entryOnlyFilterActive =
      (mood && mood !== 'all') ||
      favorite === 'true' ||
      favorite === '1' ||
      hasPhotos === 'true' ||
      hasPhotos === '1';

    if (includeTasks && !entryOnlyFilterActive) {
      const tClauses = ['t.user_id = ?'];
      const tParams = [uid];

      if (category && category !== 'all') {
        tClauses.push('t.category = ?');
        tParams.push(String(category));
      }
      if (fromParsed) {
        tClauses.push('t.due_date >= ?');
        tParams.push(fromParsed.dateStr);
      }
      if (toParsed) {
        tClauses.push('t.due_date <= ?');
        tParams.push(toParsed.dateStr);
      }

      for (const token of tokens) {
        const like = `%${token.toLowerCase()}%`;
        const dateIso = normalizeDateToken(token);
        const tokenParts = [
          'LOWER(COALESCE(t.title, \'\')) LIKE ?',
          'LOWER(COALESCE(t.description, \'\')) LIKE ?',
          'LOWER(COALESCE(t.category, \'\')) LIKE ?',
          'LOWER(COALESCE(t.status, \'\')) LIKE ?',
          'LOWER(COALESCE(t.priority, \'\')) LIKE ?',
          'LOWER(COALESCE(DATE_FORMAT(t.due_date, \'%d-%m-%Y\'), \'\')) LIKE ?',
          'LOWER(COALESCE(DATE_FORMAT(t.due_date, \'%d %M %Y\'), \'\')) LIKE ?',
          'LOWER(COALESCE(DATE_FORMAT(t.due_date, \'%Y-%m-%d\'), \'\')) LIKE ?',
        ];
        tParams.push(like, like, like, like, like, like, like, like);
        if (dateIso) {
          tokenParts.push('t.due_date = ?');
          tParams.push(dateIso);
        }
        tClauses.push(`(${tokenParts.join(' OR ')})`);
      }

      const tWhere = tClauses.join(' AND ');
      const tOrder =
        sort === 'oldest'
          ? 'COALESCE(t.due_date, \'9999-12-31\') ASC, t.created_at ASC'
          : sort === 'title'
          ? 'LOWER(t.title) ASC'
          : 'COALESCE(t.due_date, \'1970-01-01\') DESC, t.created_at DESC';

      const [[tCountRow]] = await pool.execute(
        `SELECT COUNT(*) AS cnt FROM tasks t WHERE ${tWhere}`,
        tParams
      );
      tasksCount = Number(tCountRow?.cnt || 0);

      const [tRows] = await pool.execute(
        `SELECT t.* FROM tasks t WHERE ${tWhere} ORDER BY ${tOrder} LIMIT ${limit} OFFSET ${offset}`,
        tParams
      );
      tasks = tRows.map(mapTaskRow);
    }

    return res.json({
      query: String(q || '').trim(),
      entries,
      tasks,
      counts: {
        entries: entriesCount,
        tasks: tasksCount,
        total: entriesCount + tasksCount,
        userTotalEntries,
        userTotalTasks,
      },
      pagination: {
        page,
        limit,
        hasMoreEntries: offset + entries.length < entriesCount,
        hasMoreTasks: offset + tasks.length < tasksCount,
      },
    });
  } catch (err) {
    console.error('[search] error:', err.code || err.message);
    if (
      err.code === 'ECONNREFUSED' ||
      err.code === 'ER_ACCESS_DENIED_ERROR' ||
      err.code === 'PROTOCOL_CONNECTION_LOST' ||
      err.code === 'ER_BAD_DB_ERROR'
    ) {
      return res.status(503).json({
        error: 'Database connection unavailable. Please verify MySQL Server is running.',
        code: 'DB_ERROR',
      });
    }
    return res.status(500).json({ error: 'Search request failed. Please try again.' });
  }
});

export default router;
