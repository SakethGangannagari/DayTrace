import { getDaysInMonth, getNowPartsInTimezone, isLeapYear, parseDateStr } from './dateUtils.js';

export const VALID_FREQUENCIES = [
  'Once',
  'Daily',
  'Weekdays',
  'Weekends',
  'Weekly',
  'Monthly',
  'Yearly',
  'Custom days',
];

export const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const JS_DAY_TO_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Converts legacy/synonym frequencies cleanly */
export function normalizeFrequency(freq) {
  const s = String(freq || 'Daily').trim();
  if (s === 'Sundays') return { frequency: 'Custom days', customDays: 'Sun' };
  if (VALID_FREQUENCIES.includes(s)) return { frequency: s, customDays: null };
  return { frequency: 'Daily', customDays: null };
}

export function normalizeCustomDays(days) {
  if (!days) return '';
  const list = Array.isArray(days) ? days : String(days).split(',');
  const cleaned = list
    .map((d) => d.trim().slice(0, 3))
    .map((d) => d.charAt(0).toUpperCase() + d.slice(1).toLowerCase())
    .filter((d) => WEEKDAY_NAMES.includes(d));
  return Array.from(new Set(cleaned)).sort(
    (a, b) => WEEKDAY_NAMES.indexOf(a) - WEEKDAY_NAMES.indexOf(b)
  ).join(',');
}

/**
 * Computes timezone offset in minutes (tz - UTC) at a given UTC instant.
 * Example: Asia/Kolkata -> +330.
 */
function getTzOffsetMinutes(timezone, utcDate) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    timeZoneName: 'shortOffset',
  });
  const part = fmt.formatToParts(utcDate).find((p) => p.type === 'timeZoneName')?.value || 'GMT';
  const m = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(part.replace(/\s+/g, ''));
  if (!m) return 0;
  const sign = m[1] === '-' ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3] || 0));
}

/** Converts a local wall-clock dateStr (YYYY-MM-DD) + hhmm (HH:MM) in `timezone` -> UTC Date. */
export function zonedDateTimeToUtc(dateStr, hhmm, timezone = 'Asia/Kolkata') {
  const p = parseDateStr(dateStr);
  const tm = /^(\d{2}):(\d{2})/.exec(String(hhmm || '09:00').trim());
  if (!p || !tm) return null;
  const h = Number(tm[1]);
  const min = Number(tm[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;

  // First pass estimate at UTC
  const roughUtc = new Date(Date.UTC(p.year, p.month - 1, p.day, h, min, 0, 0));
  const offset1 = getTzOffsetMinutes(timezone, roughUtc);
  const adjusted = new Date(roughUtc.getTime() - offset1 * 60_000);
  // Refine once for DST boundaries
  const offset2 = getTzOffsetMinutes(timezone, adjusted);
  if (offset2 !== offset1) {
    return new Date(roughUtc.getTime() - offset2 * 60_000);
  }
  return adjusted;
}

export function addDaysIso(dateStr, deltaDays) {
  const p = parseDateStr(dateStr);
  if (!p) return dateStr;
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day + deltaDays, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export function getWeekdayShort(dateStr) {
  const p = parseDateStr(dateStr);
  if (!p) return '';
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0));
  return JS_DAY_TO_SHORT[dt.getUTCDay()];
}

export function matchesFrequencyOnDate(rem, dateStr) {
  const { frequency } = normalizeFrequency(rem.frequency);
  const customDaysRaw =
    rem.customDays || (rem.frequency === 'Sundays' ? 'Sun' : '');
  const anchorStr = rem.reminderDate ? String(rem.reminderDate).slice(0, 10) : null;
  const p = parseDateStr(dateStr);
  if (!p) return false;
  const wd = getWeekdayShort(dateStr);

  if (frequency === 'Once') {
    return anchorStr ? dateStr === anchorStr : true;
  }
  if (frequency === 'Daily') return true;
  if (frequency === 'Weekdays') return !['Sat', 'Sun'].includes(wd);
  if (frequency === 'Weekends') return ['Sat', 'Sun'].includes(wd);
  if (frequency === 'Custom days') {
    const allowed = normalizeCustomDays(customDaysRaw)
      .split(',')
      .filter(Boolean);
    if (allowed.length === 0) return true;
    return allowed.includes(wd);
  }
  if (frequency === 'Weekly') {
    const anchorWd = anchorStr ? getWeekdayShort(anchorStr) : 'Mon';
    return wd === anchorWd;
  }
  if (frequency === 'Monthly') {
    const targetDay = anchorStr ? parseDateStr(anchorStr)?.day || 1 : 1;
    const maxDay = getDaysInMonth(p.year, p.month);
    return p.day === Math.min(targetDay, maxDay);
  }
  if (frequency === 'Yearly') {
    const anchor = anchorStr ? parseDateStr(anchorStr) : { month: 1, day: 1 };
    const targetMonth = anchor?.month || 1;
    const targetDay = anchor?.day || 1;
    if (p.month !== targetMonth) return false;
    if (targetMonth === 2 && targetDay === 29 && !isLeapYear(p.year)) {
      return p.day === 28;
    }
    return p.day === targetDay;
  }
  return true;
}

/**
 * Computes the next UTC trigger Date strictly after `fromDate` (defaults to now).
 * Returns null if a one-time reminder is already in the past.
 */
export function computeNextRunUtc(rem, timezone = 'Asia/Kolkata', fromDate = new Date()) {
  const { frequency } = normalizeFrequency(rem.frequency);
  const hhmm = String(rem.time || rem.reminderTime || '09:00').slice(0, 5);
  const nowParts = getNowPartsInTimezone(timezone, fromDate);

  // One-time reminder
  if (frequency === 'Once') {
    const dateStr = rem.reminderDate ? String(rem.reminderDate).slice(0, 10) : nowParts.dateStr;
    const targetUtc = zonedDateTimeToUtc(dateStr, hhmm, timezone);
    if (!targetUtc) return null;
    // Allow 59s grace window when newly scheduled for the exact current minute
    return targetUtc.getTime() >= fromDate.getTime() - 1000 ? targetUtc : null;
  }

  // Recurring reminder: search up to 400 days forward (covers Yearly + leap day safely)
  for (let offset = 0; offset <= 400; offset += 1) {
    const candidateDate = addDaysIso(nowParts.dateStr, offset);
    if (!matchesFrequencyOnDate(rem, candidateDate)) continue;
    const candidateUtc = zonedDateTimeToUtc(candidateDate, hhmm, timezone);
    if (candidateUtc && candidateUtc.getTime() > fromDate.getTime()) {
      return candidateUtc;
    }
  }
  return null;
}

/**
 * Computes the reminder trigger date & time for a task based on its due_date,
 * start_time, and reminder_option.
 */
export function computeTaskReminderSchedule(task, timezone = 'Asia/Kolkata') {
  const opt = task.reminderOption || task.reminder_option || 'none';
  if (!opt || opt === 'none') return null;
  const dueDate = task.dueDate || (task.due_date ? String(task.due_date).slice(0, 10) : '');
  const startTime = task.startTime || (task.start_time ? String(task.start_time).slice(0, 5) : '');
  const customTime =
    task.reminderCustomTime ||
    (task.reminder_custom_time ? String(task.reminder_custom_time).slice(0, 5) : '');

  if (!dueDate) return null;

  if (opt === 'custom') {
    if (!customTime) return null;
    const utc = zonedDateTimeToUtc(dueDate, customTime, timezone);
    return utc ? { dateStr: dueDate, hhmm: customTime, utc } : null;
  }

  const baseTime = startTime || '09:00';
  const baseUtc = zonedDateTimeToUtc(dueDate, baseTime, timezone);
  if (!baseUtc) return null;

  const offsetMap = {
    at_start: 0,
    '5m': 5,
    '10m': 10,
    '15m': 15,
    '30m': 30,
    '1h': 60,
    '1d': 1440,
  };
  const minusMinutes = offsetMap[opt];
  if (minusMinutes === undefined) return null;
  const targetUtc = new Date(baseUtc.getTime() - minusMinutes * 60_000);
  const parts = getNowPartsInTimezone(timezone, targetUtc);
  return { dateStr: parts.dateStr, hhmm: parts.hhmm, utc: targetUtc };
}
