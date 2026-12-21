export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year, month1Based) {
  if (month1Based === 2) return isLeapYear(year) ? 29 : 28;
  if ([4, 6, 9, 11].includes(month1Based)) return 30;
  return 31;
}

export function isValidCalendarDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2200) return false;
  if (month < 1 || month > 12) return false;
  const maxDay = getDaysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

export function parseDateStr(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim().slice(0, 10));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return {
    dateStr: `${m[1]}-${m[2]}-${m[3]}`,
    monthDay: `${m[2]}-${m[3]}`,
    year,
    month,
    day,
  };
}

export function getNowPartsInTimezone(timezone = 'Asia/Kolkata', now = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hour12: false,
    });
    const parts = Object.fromEntries(
      formatter
        .formatToParts(now)
        .filter((p) => p.type !== 'literal')
        .map((p) => [p.type, p.value])
    );
    const hour = String(Number(parts.hour) % 24).padStart(2, '0');
    const minute = String(Number(parts.minute)).padStart(2, '0');
    return {
      dateStr: `${parts.year}-${parts.month}-${parts.day}`,
      monthDay: `${parts.month}-${parts.day}`,
      year: Number(parts.year),
      day: Number(parts.day),
      hhmm: `${hour}:${minute}`,
      weekday: parts.weekday,
    };
  } catch {
    return getNowPartsInTimezone('Asia/Kolkata', now);
  }
}

export function getTodayDateStrInTz(timezone = 'Asia/Kolkata', now = new Date()) {
  return getNowPartsInTimezone(timezone, now).dateStr;
}

export function isPastDate(dateStr, timezone = 'Asia/Kolkata', now = new Date()) {
  const parsed = parseDateStr(dateStr);
  if (!parsed) return false;
  const today = getTodayDateStrInTz(timezone, now);
  return parsed.dateStr < today;
}

export const LOCKED_DATE_MESSAGE =
  'This date is locked. You can only view previous diary entries and tasks.';

export function toMysqlDateTime(isoOrDate) {
  if (!isoOrDate) return null;
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 19).replace('T', ' ');
}

export function fromMysqlDateTime(value) {
  if (!value) return null;
  const str = String(value);
  if (str.includes('T')) return str;
  return `${str.replace(' ', 'T')}Z`;
}
