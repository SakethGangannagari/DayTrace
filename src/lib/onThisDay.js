import { isLeapYear, parseDateStr } from './dateUtils';

/**
 * Core "On This Day" retrieval engine.
 *
 * Rules:
 * 1. Compares local calendar date monthDay (MM-DD) — never UTC-shifted timestamps.
 * 2. Strictly excludes current-year and future-year entries (entry.year < target.year).
 * 3. Only includes published entries (excludes drafts).
 * 4. Leap-year handling:
 *    - If target date is Feb 29 (leap year), matches previous Feb 29 entries.
 *    - If target date is Feb 28 in a non-leap year and includeLeapDayOnFeb28 is true,
 *      also retrieves previous Feb 29 leap-day memories marked with isLeapDayFallback: true.
 * 5. Returns memories sorted by year descending, then createdAt descending.
 */
export function getOnThisDayMemories(
  entries,
  targetDateStr,
  { includeLeapDayOnFeb28 = true } = {}
) {
  const target = parseDateStr(targetDateStr);
  if (!target) {
    return {
      targetDate: targetDateStr,
      monthDay: '',
      isTargetLeapYear: false,
      leapDayFallbackActive: false,
      memories: [],
      groupedByYear: [],
    };
  }

  const targetIsLeap = isLeapYear(target.year);
  const leapDayFallbackActive =
    includeLeapDayOnFeb28 && !targetIsLeap && target.monthDay === '02-28';

  const matches = entries
    .filter((entry) => {
      if (!entry || entry.status === 'draft') return false;
      const entryParsed = parseDateStr(entry.date);
      if (!entryParsed) return false;
      const entryMonthDay = entry.monthDay || entryParsed.monthDay;
      const entryYear = Number(entry.year || entryParsed.year);

      // Strictly exclude current-year and future-year entries
      if (entryYear >= target.year) return false;

      if (entryMonthDay === target.monthDay) return true;
      if (leapDayFallbackActive && entryMonthDay === '02-29') return true;
      return false;
    })
    .map((entry) => {
      const entryParsed = parseDateStr(entry.date);
      const entryYear = Number(entry.year || entryParsed.year);
      const entryMonthDay = entry.monthDay || entryParsed.monthDay;
      const yearsAgo = target.year - entryYear;
      const isLeapDayMemory = entryMonthDay === '02-29';
      const isLeapDayFallback = leapDayFallbackActive && isLeapDayMemory;
      return {
        ...entry,
        entryYear,
        yearsAgo,
        yearsAgoLabel: yearsAgo === 1 ? '1 year ago' : `${yearsAgo} years ago`,
        isLeapDayMemory,
        isLeapDayFallback,
      };
    })
    .sort((a, b) => {
      if (b.entryYear !== a.entryYear) return b.entryYear - a.entryYear;
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

  // Group by year descending
  const yearMap = new Map();
  for (const mem of matches) {
    if (!yearMap.has(mem.entryYear)) {
      yearMap.set(mem.entryYear, {
        year: mem.entryYear,
        yearsAgo: mem.yearsAgo,
        yearsAgoLabel: mem.yearsAgoLabel,
        entries: [],
      });
    }
    yearMap.get(mem.entryYear).entries.push(mem);
  }

  return {
    targetDate: target.dateStr,
    monthDay: target.monthDay,
    isTargetLeapYear: targetIsLeap,
    leapDayFallbackActive,
    memories: matches,
    groupedByYear: Array.from(yearMap.values()),
  };
}
