import { Router } from 'express';
import { pool } from '../config/db.js';
import { ensureUserExists } from './bootstrap.js';
import {
  LOCKED_DATE_MESSAGE,
  fromMysqlDateTime,
  getDaysInMonth,
  getTodayDateStrInTz,
  isPastDate,
  parseDateStr,
} from '../utils/dateUtils.js';
import { cleanText } from '../utils/sanitize.js';

const router = Router();

const INCOME_CATEGORIES = new Set([
  'Salary',
  'Business',
  'Freelancing',
  'Investment Income',
  'Bonus',
  'Rental Income',
  'Gifts',
  'Other Income',
]);

const EXPENSE_CATEGORIES = new Set([
  'Food',
  'Travel',
  'Fuel',
  'Shopping',
  'Rent',
  'Electricity',
  'Mobile Recharge',
  'Entertainment',
  'Medical',
  'Education',
  'EMI',
  'Groceries',
  'Personal',
  'Business Expenses',
  'Other Expenses',
]);

const PAYMENT_METHODS = new Set([
  'Cash',
  'UPI',
  'Debit Card',
  'Credit Card',
  'Bank Transfer',
  'Other',
]);

// Exact integer-paise arithmetic helpers (avoids IEEE-754 floating point drift)
function toPaise(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100);
}

function fromPaise(paise) {
  return Number((Number(paise || 0) / 100).toFixed(2));
}

function trimTime(value) {
  if (!value) return '';
  const m = /^(\d{2}:\d{2})/.exec(String(value).trim());
  return m ? m[1] : '';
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
  return { provided: true, value: `${m[1]}:${m[2]}:00` };
}

function addDaysIso(dateStr, delta) {
  const p = parseDateStr(dateStr);
  if (!p) return dateStr;
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day + delta, 12, 0, 0));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWeekBoundsMonToSun(dateStr) {
  const p = parseDateStr(dateStr);
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0));
  const jsDay = dt.getUTCDay();
  const diffFromMon = jsDay === 0 ? -6 : 1 - jsDay;
  const start = addDaysIso(dateStr, diffFromMon);
  return { start, end: addDaysIso(start, 6) };
}

function getMonthBounds(dateStr) {
  const p = parseDateStr(dateStr);
  const last = getDaysInMonth(p.year, p.month);
  const mm = String(p.month).padStart(2, '0');
  return { start: `${p.year}-${mm}-01`, end: `${p.year}-${mm}-${String(last).padStart(2, '0')}` };
}

function getPrevMonthBounds(dateStr) {
  const p = parseDateStr(dateStr);
  const dt = new Date(Date.UTC(p.year, p.month - 2, 15));
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  const last = getDaysInMonth(y, m);
  const mm = String(m).padStart(2, '0');
  return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${String(last).padStart(2, '0')}` };
}

function getYearBounds(year) {
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

function mapTxRow(row) {
  return {
    id: row.id,
    transactionType: row.transaction_type,
    amount: fromPaise(Math.round(Number(row.amount) * 100)),
    transactionDate: String(row.transaction_date).slice(0, 10),
    transactionTime: trimTime(row.transaction_time),
    category: row.category,
    description: row.description,
    paymentMethod: row.payment_method,
    notes: row.notes || '',
    createdAt: fromMysqlDateTime(row.created_at),
    updatedAt: fromMysqlDateTime(row.updated_at),
  };
}

async function getUserTimezone(uid) {
  const [[row]] = await pool.execute('SELECT timezone FROM user_settings WHERE user_id = ?', [uid]);
  return row?.timezone || 'Asia/Kolkata';
}

function buildSummaryObject(incomePaise, expensePaise, txCount = 0) {
  const netPaise = incomePaise - expensePaise;
  const savingsRate =
    incomePaise > 0 ? Number(((netPaise / incomePaise) * 100).toFixed(1)) : null;
  const status = netPaise > 0 ? 'profit' : netPaise < 0 ? 'loss' : 'break_even';
  return {
    totalIncome: fromPaise(incomePaise),
    totalExpenses: fromPaise(expensePaise),
    netBalance: fromPaise(netPaise),
    savingsRate,
    status,
    transactionCount: Number(txCount || 0),
    incomePaise,
    expensePaise,
    netPaise,
  };
}

async function summarizeRange(uid, start, end, todayCap) {
  // Strictly exclude future-dated transactions from actual financial summaries
  const effectiveEnd = todayCap && end > todayCap ? todayCap : end;
  if (effectiveEnd < start) {
    return {
      ...buildSummaryObject(0, 0, 0),
      start,
      end,
      effectiveEnd,
    };
  }
  const [[row]] = await pool.execute(
    `SELECT
       COALESCE(SUM(CASE WHEN transaction_type = 'income' THEN ROUND(amount * 100) ELSE 0 END), 0) AS income_paise,
       COALESCE(SUM(CASE WHEN transaction_type = 'expense' THEN ROUND(amount * 100) ELSE 0 END), 0) AS expense_paise,
       COUNT(*) AS tx_count
     FROM financial_transactions
     WHERE user_id = ? AND transaction_date >= ? AND transaction_date <= ?`,
    [uid, start, effectiveEnd]
  );
  return {
    ...buildSummaryObject(
      Number(row?.income_paise || 0),
      Number(row?.expense_paise || 0),
      Number(row?.tx_count || 0)
    ),
    start,
    end,
    effectiveEnd,
  };
}

function computeDelta(currentSummary, prevSummary) {
  if (!prevSummary || prevSummary.transactionCount === 0) {
    return null;
  }
  const diffPaise = currentSummary.netPaise - prevSummary.netPaise;
  const baseAbs = Math.abs(prevSummary.netPaise);
  const percentChange =
    baseAbs > 0 ? Number(((diffPaise / baseAbs) * 100).toFixed(1)) : null;
  return {
    netDelta: fromPaise(diffPaise),
    percentChange,
    previousNet: prevSummary.netBalance,
  };
}

// ============================================================================
// TRANSACTIONS CRUD
// ============================================================================

// GET /api/finance/transactions
router.get('/transactions', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const {
      date,
      from,
      to,
      type = 'all',
      category = 'all',
      paymentMethod = 'all',
      q = '',
      sort = 'newest',
    } = req.query;

    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || '20'), 10) || 20));
    const offset = (page - 1) * limit;

    const clauses = ['user_id = ?'];
    const params = [uid];

    if (date && parseDateStr(String(date))) {
      clauses.push('transaction_date = ?');
      params.push(parseDateStr(String(date)).dateStr);
    } else {
      if (from && parseDateStr(String(from))) {
        clauses.push('transaction_date >= ?');
        params.push(parseDateStr(String(from)).dateStr);
      }
      if (to && parseDateStr(String(to))) {
        clauses.push('transaction_date <= ?');
        params.push(parseDateStr(String(to)).dateStr);
      }
    }

    if (type === 'income' || type === 'expense') {
      clauses.push('transaction_type = ?');
      params.push(type);
    }
    if (category && category !== 'all') {
      clauses.push('category = ?');
      params.push(String(category));
    }
    if (paymentMethod && paymentMethod !== 'all') {
      clauses.push('payment_method = ?');
      params.push(String(paymentMethod));
    }
    if (String(q || '').trim()) {
      const like = `%${String(q).trim().toLowerCase()}%`;
      clauses.push(
        '(LOWER(description) LIKE ? OR LOWER(COALESCE(notes, \'\')) LIKE ? OR LOWER(category) LIKE ?)'
      );
      params.push(like, like, like);
    }

    const whereSql = clauses.join(' AND ');
    const orderSql =
      sort === 'oldest'
        ? 'transaction_date ASC, (transaction_time IS NULL) ASC, transaction_time ASC, created_at ASC'
        : sort === 'amount_desc'
        ? 'amount DESC, transaction_date DESC'
        : sort === 'amount_asc'
        ? 'amount ASC, transaction_date DESC'
        : 'transaction_date DESC, (transaction_time IS NULL) ASC, transaction_time DESC, created_at DESC';

    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS cnt FROM financial_transactions WHERE ${whereSql}`,
      params
    );
    const total = Number(countRow?.cnt || 0);

    const [rows] = await pool.execute(
      `SELECT * FROM financial_transactions WHERE ${whereSql} ORDER BY ${orderSql} LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    res.json({
      transactions: rows.map(mapTxRow),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
});

function validateTransactionBody(body) {
  const type = body.transactionType === 'income' ? 'income' : body.transactionType === 'expense' ? 'expense' : '';
  if (!type) return { error: 'Transaction type must be income or expense.' };

  const paise = toPaise(body.amount);
  if (paise === null || paise <= 0) {
    return { error: 'Amount must be a positive number greater than ₹0.' };
  }
  if (paise > 9999999999999) {
    return { error: 'Amount exceeds maximum supported value.' };
  }

  const parsedDate = parseDateStr(String(body.transactionDate || ''));
  if (!parsedDate) {
    return { error: 'Please provide a valid Transaction Date (YYYY-MM-DD).' };
  }

  const timeParsed = parseTime24(body.transactionTime);
  if (timeParsed.invalid) {
    return { error: 'Invalid transaction time. Expected HH:MM (24-hour).' };
  }

  const category = cleanText(body.category, 60);
  const allowedCats = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  if (!allowedCats.has(category)) {
    return { error: `Invalid ${type} category.` };
  }

  const description = cleanText(body.description, 255);
  if (!description) {
    return { error: 'Reason / Description is required.' };
  }

  const paymentMethod = cleanText(body.paymentMethod || 'UPI', 40);
  if (!PAYMENT_METHODS.has(paymentMethod)) {
    return { error: 'Invalid payment method.' };
  }

  return {
    value: {
      transactionType: type,
      amountFormatted: fromPaise(paise).toFixed(2),
      transactionDate: parsedDate.dateStr,
      transactionTime: timeParsed.provided ? timeParsed.value : null,
      category,
      description,
      paymentMethod,
      notes: cleanText(body.notes, 5000),
    },
  };
}

// POST /api/finance/transactions
router.post('/transactions', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const { error, value } = validateTransactionBody(req.body);
    if (error) return res.status(400).json({ error });

    const tz = await getUserTimezone(uid);
    if (isPastDate(value.transactionDate, tz)) {
      return res.status(403).json({ error: LOCKED_DATE_MESSAGE });
    }

    const id = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await pool.execute(
      `INSERT INTO financial_transactions
       (id, user_id, transaction_type, amount, transaction_date, transaction_time, category, description, payment_method, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        uid,
        value.transactionType,
        value.amountFormatted,
        value.transactionDate,
        value.transactionTime,
        value.category,
        value.description,
        value.paymentMethod,
        value.notes,
      ]
    );

    const [[row]] = await pool.execute(
      'SELECT * FROM financial_transactions WHERE id = ? AND user_id = ?',
      [id, uid]
    );
    res.status(201).json({ transaction: mapTxRow(row) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/finance/transactions/:id
router.put('/transactions/:id', async (req, res, next) => {
  try {
    const uid = req.user.uid;
    const [[existing]] = await pool.execute(
      'SELECT * FROM financial_transactions WHERE id = ? AND user_id = ?',
      [req.params.id, uid]
    );
    if (!existing) return res.status(404).json({ error: 'Transaction not found.' });

    const tz = await getUserTimezone(uid);
    if (isPastDate(String(existing.transaction_date).slice(0, 10), tz)) {
      return res.status(403).json({ error: LOCKED_DATE_MESSAGE });
    }

    const { error, value } = validateTransactionBody(req.body);
    if (error) return res.status(400).json({ error });

    if (isPastDate(value.transactionDate, tz)) {
      return res.status(403).json({ error: LOCKED_DATE_MESSAGE });
    }

    await pool.execute(
      `UPDATE financial_transactions
       SET transaction_type = ?, amount = ?, transaction_date = ?, transaction_time = ?,
           category = ?, description = ?, payment_method = ?, notes = ?
       WHERE id = ? AND user_id = ?`,
      [
        value.transactionType,
        value.amountFormatted,
        value.transactionDate,
        value.transactionTime,
        value.category,
        value.description,
        value.paymentMethod,
        value.notes,
        req.params.id,
        uid,
      ]
    );

    const [[row]] = await pool.execute(
      'SELECT * FROM financial_transactions WHERE id = ? AND user_id = ?',
      [req.params.id, uid]
    );
    res.json({ transaction: mapTxRow(row) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/finance/transactions/:id
router.delete('/transactions/:id', async (req, res, next) => {
  try {
    const uid = req.user.uid;
    const [[existing]] = await pool.execute(
      'SELECT id, transaction_date FROM financial_transactions WHERE id = ? AND user_id = ?',
      [req.params.id, uid]
    );
    if (!existing) return res.status(404).json({ error: 'Transaction not found.' });

    const tz = await getUserTimezone(uid);
    if (isPastDate(String(existing.transaction_date).slice(0, 10), tz)) {
      return res.status(403).json({ error: LOCKED_DATE_MESSAGE });
    }

    await pool.execute(
      'DELETE FROM financial_transactions WHERE id = ? AND user_id = ?',
      [req.params.id, uid]
    );
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// SUMMARIES & CHARTS (All strictly exclude future-dated rows > todayIST!)
// ============================================================================

router.get('/summaries/daily', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const tz = await getUserTimezone(uid);
    const today = getTodayDateStrInTz(tz);
    const parsed = parseDateStr(String(req.query.date || today)) || parseDateStr(today);
    const current = await summarizeRange(uid, parsed.dateStr, parsed.dateStr, today);
    const prevDate = addDaysIso(parsed.dateStr, -1);
    const previous = await summarizeRange(uid, prevDate, prevDate, today);
    res.json({ ...current, comparison: computeDelta(current, previous), timezone: tz, today });
  } catch (err) {
    next(err);
  }
});

router.get('/summaries/weekly', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const tz = await getUserTimezone(uid);
    const today = getTodayDateStrInTz(tz);
    const anchor = parseDateStr(String(req.query.date || today))?.dateStr || today;
    const bounds = getWeekBoundsMonToSun(anchor);
    const prevBounds = { start: addDaysIso(bounds.start, -7), end: addDaysIso(bounds.end, -7) };
    const current = await summarizeRange(uid, bounds.start, bounds.end, today);
    const previous = await summarizeRange(uid, prevBounds.start, prevBounds.end, today);
    res.json({ ...current, comparison: computeDelta(current, previous), timezone: tz, today });
  } catch (err) {
    next(err);
  }
});

router.get('/summaries/monthly', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const tz = await getUserTimezone(uid);
    const today = getTodayDateStrInTz(tz);
    const anchor = parseDateStr(String(req.query.date || today))?.dateStr || today;
    const bounds = getMonthBounds(anchor);
    const prevBounds = getPrevMonthBounds(anchor);
    const current = await summarizeRange(uid, bounds.start, bounds.end, today);
    const previous = await summarizeRange(uid, prevBounds.start, prevBounds.end, today);
    res.json({ ...current, comparison: computeDelta(current, previous), timezone: tz, today });
  } catch (err) {
    next(err);
  }
});

router.get('/summaries/yearly', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const tz = await getUserTimezone(uid);
    const today = getTodayDateStrInTz(tz);
    const yearNum = Number.parseInt(String(req.query.year || today.slice(0, 4)), 10) || Number(today.slice(0, 4));
    const bounds = getYearBounds(yearNum);
    const prevBounds = getYearBounds(yearNum - 1);
    const current = await summarizeRange(uid, bounds.start, bounds.end, today);
    const previous = await summarizeRange(uid, prevBounds.start, prevBounds.end, today);
    res.json({ ...current, year: yearNum, comparison: computeDelta(current, previous), timezone: tz, today });
  } catch (err) {
    next(err);
  }
});

// All 4 Period-wise Profit/Loss cards + active period summary
router.get('/summaries/overview', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const tz = await getUserTimezone(uid);
    const today = getTodayDateStrInTz(tz);
    const todayYear = Number(today.slice(0, 4));

    const yesterday = addDaysIso(today, -1);
    const wBounds = getWeekBoundsMonToSun(today);
    const pwBounds = { start: addDaysIso(wBounds.start, -7), end: addDaysIso(wBounds.end, -7) };
    const mBounds = getMonthBounds(today);
    const pmBounds = getPrevMonthBounds(today);
    const yBounds = getYearBounds(todayYear);
    const pyBounds = getYearBounds(todayYear - 1);

    const [dCur, dPrev, wCur, wPrev, mCur, mPrev, yCur, yPrev] = await Promise.all([
      summarizeRange(uid, today, today, today),
      summarizeRange(uid, yesterday, yesterday, today),
      summarizeRange(uid, wBounds.start, wBounds.end, today),
      summarizeRange(uid, pwBounds.start, pwBounds.end, today),
      summarizeRange(uid, mBounds.start, mBounds.end, today),
      summarizeRange(uid, pmBounds.start, pmBounds.end, today),
      summarizeRange(uid, yBounds.start, yBounds.end, today),
      summarizeRange(uid, pyBounds.start, pyBounds.end, today),
    ]);

    const activeFrom = parseDateStr(String(req.query.from || mBounds.start))?.dateStr || mBounds.start;
    const activeTo = parseDateStr(String(req.query.to || mBounds.end))?.dateStr || mBounds.end;
    const activeSummary = await summarizeRange(uid, activeFrom, activeTo, today);

    res.json({
      today,
      timezone: tz,
      active: activeSummary,
      periods: {
        today: { ...dCur, comparison: computeDelta(dCur, dPrev) },
        week: { ...wCur, comparison: computeDelta(wCur, wPrev) },
        month: { ...mCur, comparison: computeDelta(mCur, mPrev) },
        year: { ...yCur, comparison: computeDelta(yCur, yPrev) },
      },
    });
  } catch (err) {
    next(err);
  }
});

// Category-wise expenditure breakdown
router.get('/summaries/categories', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const tz = await getUserTimezone(uid);
    const today = getTodayDateStrInTz(tz);
    const mBounds = getMonthBounds(today);
    const from = parseDateStr(String(req.query.from || mBounds.start))?.dateStr || mBounds.start;
    const toRaw = parseDateStr(String(req.query.to || mBounds.end))?.dateStr || mBounds.end;
    const to = toRaw > today ? today : toRaw;

    if (to < from) return res.json({ categories: [], totalExpenses: 0 });

    const [rows] = await pool.execute(
      `SELECT category, SUM(ROUND(amount * 100)) AS total_paise, COUNT(*) AS tx_count
       FROM financial_transactions
       WHERE user_id = ? AND transaction_type = 'expense'
         AND transaction_date >= ? AND transaction_date <= ?
       GROUP BY category
       ORDER BY total_paise DESC`,
      [uid, from, to]
    );

    const totalPaise = rows.reduce((s, r) => s + Number(r.total_paise || 0), 0);
    res.json({
      totalExpenses: fromPaise(totalPaise),
      categories: rows.map((r) => ({
        category: r.category,
        amount: fromPaise(Number(r.total_paise || 0)),
        count: Number(r.tx_count || 0),
        percentage:
          totalPaise > 0 ? Number(((Number(r.total_paise) / totalPaise) * 100).toFixed(1)) : 0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Aggregated datasets for all 5 Recharts visualizations (excluding future rows > todayIST)
router.get('/charts', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const tz = await getUserTimezone(uid);
    const today = getTodayDateStrInTz(tz);
    const mBounds = getMonthBounds(today);
    const from = parseDateStr(String(req.query.from || mBounds.start))?.dateStr || mBounds.start;
    const toRaw = parseDateStr(String(req.query.to || mBounds.end))?.dateStr || mBounds.end;
    const effectiveTo = toRaw > today ? today : toRaw;
    const chartYear = Number.parseInt(String(req.query.year || today.slice(0, 4)), 10) || Number(today.slice(0, 4));
    const yearEndCap = `${chartYear}-12-31` > today ? today : `${chartYear}-12-31`;

    // 1. Daily series (for Income vs Expenses + Daily Spending Trend)
    const dailyRows =
      effectiveTo >= from
        ? (
            await pool.execute(
              `SELECT transaction_date,
                      COALESCE(SUM(CASE WHEN transaction_type = 'income' THEN ROUND(amount * 100) ELSE 0 END), 0) AS income_paise,
                      COALESCE(SUM(CASE WHEN transaction_type = 'expense' THEN ROUND(amount * 100) ELSE 0 END), 0) AS expense_paise
               FROM financial_transactions
               WHERE user_id = ? AND transaction_date >= ? AND transaction_date <= ?
               GROUP BY transaction_date
               ORDER BY transaction_date ASC`,
              [uid, from, effectiveTo]
            )
          )[0]
        : [];

    const dailySeries = dailyRows.map((r) => ({
      date: String(r.transaction_date).slice(0, 10),
      label: String(r.transaction_date).slice(5, 10),
      income: fromPaise(Number(r.income_paise)),
      expenses: fromPaise(Number(r.expense_paise)),
      net: fromPaise(Number(r.income_paise) - Number(r.expense_paise)),
    }));

    // 2. Category-wise expenditure donut
    const catRows =
      effectiveTo >= from
        ? (
            await pool.execute(
              `SELECT category, SUM(ROUND(amount * 100)) AS total_paise
               FROM financial_transactions
               WHERE user_id = ? AND transaction_type = 'expense'
                 AND transaction_date >= ? AND transaction_date <= ?
               GROUP BY category
               ORDER BY total_paise DESC`,
              [uid, from, effectiveTo]
            )
          )[0]
        : [];

    const categoryExpenses = catRows.map((r) => ({
      name: r.category,
      value: fromPaise(Number(r.total_paise)),
    }));

    // 3. Monthly Income vs Expenses (Jan–Dec of chartYear)
    const [monthlyRows] = await pool.execute(
      `SELECT MONTH(transaction_date) AS m,
              COALESCE(SUM(CASE WHEN transaction_type = 'income' THEN ROUND(amount * 100) ELSE 0 END), 0) AS income_paise,
              COALESCE(SUM(CASE WHEN transaction_type = 'expense' THEN ROUND(amount * 100) ELSE 0 END), 0) AS expense_paise
       FROM financial_transactions
       WHERE user_id = ? AND transaction_date >= ? AND transaction_date <= ?
       GROUP BY MONTH(transaction_date)`,
      [uid, `${chartYear}-01-01`, yearEndCap]
    );

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthMap = new Map(monthlyRows.map((r) => [Number(r.m), r]));
    const monthlySeries = monthNames.map((name, idx) => {
      const r = monthMap.get(idx + 1);
      const inc = r ? Number(r.income_paise) : 0;
      const exp = r ? Number(r.expense_paise) : 0;
      return {
        month: name,
        income: fromPaise(inc),
        expenses: fromPaise(exp),
        net: fromPaise(inc - exp),
      };
    });

    // 4. Yearly financial performance chart
    const [yearlyRows] = await pool.execute(
      `SELECT YEAR(transaction_date) AS y,
              COALESCE(SUM(CASE WHEN transaction_type = 'income' THEN ROUND(amount * 100) ELSE 0 END), 0) AS income_paise,
              COALESCE(SUM(CASE WHEN transaction_type = 'expense' THEN ROUND(amount * 100) ELSE 0 END), 0) AS expense_paise
       FROM financial_transactions
       WHERE user_id = ? AND transaction_date <= ?
       GROUP BY YEAR(transaction_date)
       ORDER BY y ASC`,
      [uid, today]
    );

    const yearlySeries = yearlyRows.map((r) => ({
      year: String(r.y),
      income: fromPaise(Number(r.income_paise)),
      expenses: fromPaise(Number(r.expense_paise)),
      net: fromPaise(Number(r.income_paise) - Number(r.expense_paise)),
    }));

    res.json({
      dailySeries,
      categoryExpenses,
      monthlySeries,
      yearlySeries,
      chartYear,
      today,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
