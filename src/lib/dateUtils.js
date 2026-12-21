import { DEFAULT_TIMEZONE } from './constants';

/**
 * Returns local calendar date parts (year, month, day, dateStr YYYY-MM-DD, monthDay MM-DD)
 * inside the given IANA timezone. Safe against UTC midnight shifts.
 */
export function getNowInTimezone(timezone = DEFAULT_TIMEZONE, now = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(
      formatter
        .formatToParts(now)
        .filter((p) => p.type !== 'literal')
        .map((p) => [p.type, p.value])
    );
    const hourNum = Number(parts.hour) % 24;
    const year = Number(parts.year);
    const month = parts.month;
    const day = parts.day;
    return {
      year,
      month: Number(month),
      day: Number(day),
      hour: hourNum,
      minute: Number(parts.minute),
      second: Number(parts.second),
      dateStr: `${year}-${month}-${day}`,
      monthDay: `${month}-${day}`,
    };
  } catch {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return {
      year,
      month: Number(month),
      day: Number(day),
      hour: now.getHours(),
      minute: now.getMinutes(),
      second: now.getSeconds(),
      dateStr: `${year}-${month}-${day}`,
      monthDay: `${month}-${day}`,
    };
  }
}

export const LOCKED_DATE_MESSAGE =
  'This date is locked. You can only view previous diary entries and tasks.';

export function isPastCalendarDate(dateStr, todayDateStr) {
  if (!dateStr || !todayDateStr) return false;
  return String(dateStr).slice(0, 10) < String(todayDateStr).slice(0, 10);
}

export function getTodayDateStr(timezone = DEFAULT_TIMEZONE) {
  return getNowInTimezone(timezone).dateStr;
}

export function getGreeting(timezone = DEFAULT_TIMEZONE) {
  const { hour } = getNowInTimezone(timezone);
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'Good night';
}

export function formatClock(timezone = DEFAULT_TIMEZONE, now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(now);
  } catch {
    return now.toLocaleTimeString();
  }
}

export function formatFullDateInTz(timezone = DEFAULT_TIMEZONE, now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);
  } catch {
    return now.toDateString();
  }
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function isValidCalendarDate(year, month1Based, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month1Based) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2200) return false;
  if (month1Based < 1 || month1Based > 12) return false;
  const maxDay = getDaysInMonth(year, month1Based);
  return day >= 1 && day <= maxDay;
}

export function parseDateStr(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return {
    year,
    month,
    day,
    monthDay: `${match[2]}-${match[3]}`,
    dateStr: `${match[1]}-${match[2]}-${match[3]}`,
  };
}

/** Formats YYYY-MM-DD -> DD-MM-YYYY for display/manual entry without UTC conversion. */
export function isoToDisplayDMY(dateStr) {
  const parsed = parseDateStr(dateStr);
  if (!parsed) return '';
  return `${String(parsed.day).padStart(2, '0')}-${String(parsed.month).padStart(2, '0')}-${parsed.year}`;
}

/** Validates a manual DD-MM-YYYY (or loose D-M-YYYY like 2-12-2026) string and returns { valid, iso, formatted, error }. */
export function validateDisplayDMY(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    return { valid: true, iso: '', formatted: '', error: '' };
  }
  const match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(trimmed);
  if (!match) {
    return {
      valid: false,
      iso: '',
      formatted: '',
      error: 'Enter a complete date in DD-MM-YYYY format (e.g. 20-12-2026).',
    };
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1900 || year > 2200) {
    return { valid: false, iso: '', formatted: '', error: 'Year must be between 1900 and 2200.' };
  }
  if (month < 1 || month > 12) {
    return { valid: false, iso: '', formatted: '', error: 'Month must be between 01 and 12.' };
  }
  const maxDay = getDaysInMonth(year, month);
  if (day < 1 || day > maxDay) {
    const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(year, month - 1, 15))
    );
    const leapNote =
      month === 2 && !isLeapYear(year)
        ? ` (${year} is not a leap year)`
        : '';
    return {
      valid: false,
      iso: '',
      formatted: '',
      error: `Invalid date: ${monthName} ${year} only has ${maxDay} days${leapNote}.`,
    };
  }
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return {
    valid: true,
    iso: `${year}-${mm}-${dd}`,
    formatted: `${dd}-${mm}-${year}`,
    error: '',
  };
}

/** Normalizes pasted dates like DD/MM/YYYY, DD.MM.YYYY, DD-MM-YYYY, or YYYY-MM-DD -> DD-MM-YYYY. */
export function normalizePastedDateToDMY(raw) {
  const s = String(raw || '').trim();
  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (isoMatch) {
    return `${String(Number(isoMatch[3])).padStart(2, '0')}-${String(Number(isoMatch[2])).padStart(2, '0')}-${isoMatch[1]}`;
  }
  const dmyMatch = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (dmyMatch) {
    return `${String(Number(dmyMatch[1])).padStart(2, '0')}-${String(Number(dmyMatch[2])).padStart(2, '0')}-${dmyMatch[3]}`;
  }
  // Fallback: auto-format digits
  const digits = s.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
}

export function getMonthDayFromDateStr(dateStr) {
  const parsed = parseDateStr(dateStr);
  return parsed ? parsed.monthDay : '';
}

export function formatDisplayDate(dateStr, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  const parsed = parseDateStr(dateStr);
  if (!parsed) return dateStr || '';
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0));
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(dt);
}

export function formatShortDate(dateStr) {
  return formatDisplayDate(dateStr, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatMonthDayLabel(dateStr) {
  return formatDisplayDate(dateStr, { day: 'numeric', month: 'long' });
}

export function formatWeekdayShort(dateStr) {
  return formatDisplayDate(dateStr, { weekday: 'short' });
}

export function addDays(dateStr, deltaDays) {
  const parsed = parseDateStr(dateStr);
  if (!parsed) return dateStr;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays, 12, 0, 0));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDays(dateStrA, dateStrB) {
  const a = parseDateStr(dateStrA);
  const b = parseDateStr(dateStrB);
  if (!a || !b) return 0;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msA - msB) / (1000 * 60 * 60 * 24));
}

export function getDaysInMonth(year, month1Based) {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function getFirstWeekdayOfMonth(year, month1Based) {
  // 0 = Sun, 1 = Mon, ...
  return new Date(Date.UTC(year, month1Based - 1, 1)).getUTCDay();
}

export function toDateStr(year, month1Based, day) {
  return `${year}-${String(month1Based).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Calculates current & longest writing streaks from published entries
 * using local calendar date strings.
 */
export function calculateStreaks(entries, todayDateStr) {
  const datesSet = new Set(
    entries
      .filter((e) => e.status !== 'draft' && e.date)
      .map((e) => e.date)
  );
  if (datesSet.size === 0) {
    return { currentStreak: 0, longestStreak: 0, totalDaysWritten: 0 };
  }

  // Current streak: count consecutive days ending today or yesterday
  let currentStreak = 0;
  let cursor = datesSet.has(todayDateStr) ? todayDateStr : addDays(todayDateStr, -1);
  while (datesSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  // Longest streak across all history
  const sortedDates = Array.from(datesSet).sort();
  let longestStreak = 0;
  let running = 0;
  let prev = null;
  for (const d of sortedDates) {
    if (prev && diffDays(d, prev) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prev = d;
  }

  return { currentStreak, longestStreak, totalDaysWritten: datesSet.size };
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
