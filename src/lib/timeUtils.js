/** Converts 24-hour "HH:MM" (or "HH:MM:SS") -> 12-hour "hh:mm AM/PM". */
export function format24To12(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return '';
  const m = /^(\d{2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return '';
  const h24 = Number(m[1]);
  const min = m[2];
  if (h24 < 0 || h24 > 23 || Number(min) < 0 || Number(min) > 59) return '';
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${min} ${period}`;
}

/** Converts 12-hour parts { hour12, minute, period } -> 24-hour "HH:MM". */
export function parts12To24(hour12, minute, period) {
  let h = Number(hour12);
  const m = Math.min(59, Math.max(0, Number(minute) || 0));
  if (period === 'AM') {
    h = h === 12 ? 0 : h;
  } else {
    h = h === 12 ? 12 : h + 12;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Converts 24-hour "HH:MM" -> { hour12, minute, period }. */
export function parts24To12(hhmm) {
  const m = /^(\d{2}):(\d{2})/.exec(String(hhmm || '').trim());
  if (!m) return { hour12: 9, minute: 0, period: 'AM' };
  const h24 = Number(m[1]);
  const minute = Number(m[2]);
  const period = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

/** Parses manual 12-hour or 24-hour text -> { valid, hhmm, display, error }. */
export function parseTimeInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return { valid: true, hhmm: '', display: '', error: '' };

  // Match 12-hour e.g. "9:30 AM", "09:30pm", "9am", "12:05 PM"
  const m12 = /^(\d{1,2})(?::(\d{1,2}))?\s*(am|pm|a|p)$/i.exec(s);
  if (m12) {
    const h = Number(m12[1]);
    const min = m12[2] !== undefined ? Number(m12[2]) : 0;
    const period = m12[3].toLowerCase().startsWith('p') ? 'PM' : 'AM';
    if (h < 1 || h > 12 || min < 0 || min > 59) {
      return { valid: false, hhmm: '', display: '', error: 'Enter a valid time (e.g. 09:30 AM).' };
    }
    const hhmm = parts12To24(h, min, period);
    return { valid: true, hhmm, display: format24To12(hhmm), error: '' };
  }

  // Match 24-hour e.g. "09:30", "14:45"
  const m24 = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (m24) {
    const h = Number(m24[1]);
    const min = Number(m24[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) {
      return { valid: false, hhmm: '', display: '', error: 'Enter a valid time (e.g. 09:30 AM).' };
    }
    const hhmm = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    return { valid: true, hhmm, display: format24To12(hhmm), error: '' };
  }

  return {
    valid: false,
    hhmm: '',
    display: '',
    error: 'Use 12-hour format like 09:30 AM or 02:15 PM.',
  };
}

export function timeToMinutes(hhmm) {
  const m = /^(\d{2}):(\d{2})/.exec(String(hhmm || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Calculates scheduled duration between startTime & endTime (24-hour HH:MM).
 * Returns { valid, minutes, long, short, error } or null if either is empty.
 */
export function calculateTaskDuration(startTime, endTime) {
  if (!startTime || !endTime) return null;
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (startMin === null || endMin === null) return null;
  if (endMin <= startMin) {
    return {
      valid: false,
      minutes: 0,
      long: '',
      short: '',
      error: 'End time must be later than start time on the same date.',
    };
  }
  const diff = endMin - startMin;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;

  const longParts = [];
  if (hrs > 0) longParts.push(`${hrs} ${hrs === 1 ? 'hour' : 'hours'}`);
  if (mins > 0) longParts.push(`${mins} ${mins === 1 ? 'minute' : 'minutes'}`);

  const shortParts = [];
  if (hrs > 0) shortParts.push(`${hrs}h`);
  if (mins > 0) shortParts.push(`${mins}m`);

  return {
    valid: true,
    minutes: diff,
    long: longParts.join(' '),
    short: shortParts.join(' '),
    error: '',
  };
}

export function formatTaskSchedule(task) {
  const start = task?.startTime || '';
  const end = task?.endTime || '';
  if (!start && !end) return null;
  if (start && end) {
    const dur = calculateTaskDuration(start, end);
    return {
      range: `${format24To12(start)} – ${format24To12(end)}`,
      durationShort: dur?.valid ? dur.short : '',
      durationLong: dur?.valid ? dur.long : '',
    };
  }
  if (start) {
    return { range: `Starts ${format24To12(start)}`, durationShort: '', durationLong: '' };
  }
  return { range: `Ends ${format24To12(end)}`, durationShort: '', durationLong: '' };
}
