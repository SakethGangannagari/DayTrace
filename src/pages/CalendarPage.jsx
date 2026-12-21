import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  BookText,
  CheckCircle2,
  Star,
  Pencil,
  Loader2,
  Lock,
  Clock,
} from 'lucide-react';
import { formatTaskSchedule } from '../lib/timeUtils';
import { useApp } from '../context/AppContext';
import {
  formatDisplayDate,
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  isPastCalendarDate,
  toDateStr,
} from '../lib/dateUtils';
import { fetchEntriesApi } from '../lib/apiService';
import { getMoodMeta } from '../lib/constants';
import { getExcerpt } from '../lib/sanitize';
import { CategoryBadge, MoodBadge } from '../components/diary/MoodBadge';
import { EntryReaderModal } from '../components/diary/EntryReaderModal';
import { MonthDropdown, YearDropdown } from '../components/calendar/CalendarSelectors';
import { LockedDateBanner } from '../components/ui/LockedDateBanner';

export function CalendarPage() {
  const { authUser, entries, tasks, todayDateStr, toggleFavorite, deleteEntry } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramDate = searchParams.get('date');

  const initialDate =
    paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) ? paramDate : todayDateStr;
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [view, setView] = useState({
    year: Number(initialDate.slice(0, 4)),
    month: Number(initialDate.slice(5, 7)),
  });
  const [monthEntries, setMonthEntries] = useState(null);
  const [syncingMonth, setSyncingMonth] = useState(false);
  const [readerEntry, setReaderEntry] = useState(null);

  useEffect(() => {
    if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) {
      setSelectedDate(paramDate);
      setView({
        year: Number(paramDate.slice(0, 4)),
        month: Number(paramDate.slice(5, 7)),
      });
    }
  }, [paramDate]);

  // Retrieve corresponding diary entries from MySQL whenever selected month or year changes
  useEffect(() => {
    let active = true;
    if (!authUser?.uid) {
      setMonthEntries(null);
      return undefined;
    }
    const lastDay = getDaysInMonth(view.year, view.month);
    const from = toDateStr(view.year, view.month, 1);
    const to = toDateStr(view.year, view.month, lastDay);

    setSyncingMonth(true);
    fetchEntriesApi({ from, to })
      .then((rows) => {
        if (active && Array.isArray(rows)) setMonthEntries(rows);
      })
      .catch(() => {
        if (active) setMonthEntries(null);
      })
      .finally(() => {
        if (active) setSyncingMonth(false);
      });

    return () => {
      active = false;
    };
  }, [authUser?.uid, view.year, view.month, entries.length]);

  // Merge fetched MySQL month entries with live context entries so edits/favourites stay instant
  const mergedMonthEntries = useMemo(() => {
    const monthPrefix = `${view.year}-${String(view.month).padStart(2, '0')}-`;
    if (!monthEntries) {
      return entries.filter((e) => e.date?.startsWith(monthPrefix));
    }
    const liveMap = new Map(entries.map((e) => [e.id, e]));
    return monthEntries.map((row) => liveMap.get(row.id) || row);
  }, [monthEntries, entries, view.year, view.month]);

  const entriesByDate = useMemo(() => {
    const map = new Map();
    for (const e of mergedMonthEntries) {
      if (!map.has(e.date)) map.set(e.date, []);
      map.get(e.date).push(e);
    }
    return map;
  }, [mergedMonthEntries]);

  const monthPrefix = `${view.year}-${String(view.month).padStart(2, '0')}-`;
  const monthTasks = useMemo(
    () => tasks.filter((t) => t.dueDate && t.dueDate.startsWith(monthPrefix)),
    [tasks, monthPrefix]
  );

  const tasksByDate = useMemo(() => {
    const map = new Map();
    for (const t of monthTasks) {
      if (!map.has(t.dueDate)) map.set(t.dueDate, []);
      map.get(t.dueDate).push(t);
    }
    return map;
  }, [monthTasks]);

  const calendarCells = useMemo(() => {
    const total = getDaysInMonth(view.year, view.month);
    const first = getFirstWeekdayOfMonth(view.year, view.month);
    const cells = [];
    for (let i = 0; i < first; i += 1) cells.push(null);
    for (let d = 1; d <= total; d += 1) cells.push(toDateStr(view.year, view.month, d));
    return cells;
  }, [view]);

  // Smart month/year updater: preserves day number or clamps to last valid day (handles leap years!)
  const applyMonthYearChange = useCallback(
    (nextYear, nextMonth) => {
      const clampedYear = Math.min(2100, Math.max(1900, nextYear));
      const currentDay = Number(selectedDate.slice(8, 10)) || 1;
      const maxDay = getDaysInMonth(clampedYear, nextMonth);
      const nextDay = Math.min(currentDay, maxDay);
      const nextDateStr = toDateStr(clampedYear, nextMonth, nextDay);

      setView({ year: clampedYear, month: nextMonth });
      setSelectedDate(nextDateStr);
      setSearchParams({ date: nextDateStr }, { replace: true });
    },
    [selectedDate, setSearchParams]
  );

  const shiftMonth = (delta) => {
    const dt = new Date(Date.UTC(view.year, view.month - 1 + delta, 15));
    applyMonthYearChange(dt.getUTCFullYear(), dt.getUTCMonth() + 1);
  };

  const handleSelectDate = (dateStr) => {
    setSelectedDate(dateStr);
    setSearchParams({ date: dateStr }, { replace: true });
  };

  const goToday = () => {
    handleSelectDate(todayDateStr);
    setView({
      year: Number(todayDateStr.slice(0, 4)),
      month: Number(todayDateStr.slice(5, 7)),
    });
  };

  const dayEntries = entriesByDate.get(selectedDate) || [];
  const dayTasks = tasksByDate.get(selectedDate) || [];
  const isSelectedLocked = isPastCalendarDate(selectedDate, todayDateStr);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#F8FAFC] tracking-tight">
            Calendar
          </h1>
          <p className="text-sm text-slate-500 dark:text-[#94A3B8] mt-1">
            Select any date to view, create, or edit diary entries and track tasks due.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={goToday} className="dt-btn-secondary">
            Today
          </button>
          {isSelectedLocked ? (
            <button
              type="button"
              disabled
              className="dt-btn-secondary opacity-60 cursor-not-allowed"
              title="Past dates are read-only"
            >
              <Lock className="w-4 h-4" />
              Date Locked
            </button>
          ) : (
            <Link to={`/write?date=${selectedDate}`} className="dt-btn-primary">
              <Plus className="w-4 h-4" />
              New Entry on Date
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Interactive Monthly Grid */}
        <div className="xl:col-span-8 dt-card p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            {/* Independent Custom Month & Year Dropdown Selectors */}
            <div className="flex flex-wrap items-center gap-2">
              <MonthDropdown
                value={view.month}
                onChange={(nextMonth) => applyMonthYearChange(view.year, nextMonth)}
              />
              <YearDropdown
                value={view.year}
                onChange={(nextYear) => applyMonthYearChange(nextYear, view.month)}
              />
              {syncingMonth && (
                <Loader2 className="w-4 h-4 text-[#7C3AED] animate-spin ml-1" aria-label="Syncing month" />
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="text-xs font-medium text-slate-500 dark:text-[#94A3B8] tabular-nums">
                {mergedMonthEntries.length} {mergedMonthEntries.length === 1 ? 'entry' : 'entries'} ·{' '}
                {monthTasks.length} {monthTasks.length === 1 ? 'task' : 'tasks'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="p-2 rounded-[10px] border border-slate-200 dark:border-[#263247] hover:bg-slate-50 dark:hover:bg-[#1E293B] text-slate-600 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white transition"
                  aria-label="Previous month"
                  title="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="p-2 rounded-[10px] border border-slate-200 dark:border-[#263247] hover:bg-slate-50 dark:hover:bg-[#1E293B] text-slate-600 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white transition"
                  aria-label="Next month"
                  title="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {calendarCells.map((dateStr, idx) => {
              if (!dateStr) return <div key={`blank-${idx}`} className="h-16 sm:h-20" />;
              const eList = entriesByDate.get(dateStr) || [];
              const tList = tasksByDate.get(dateStr) || [];
              const isSelected = dateStr === selectedDate;
              const isToday = dateStr === todayDateStr;
              const isPast = isPastCalendarDate(dateStr, todayDateStr);
              const dayNum = Number(dateStr.slice(8, 10));

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => handleSelectDate(dateStr)}
                  title={isPast ? 'Past date (read-only history)' : undefined}
                  className={`relative h-16 sm:h-20 rounded-xl p-1.5 sm:p-2 border text-left flex flex-col justify-between transition ${
                    isSelected
                      ? isPast
                        ? 'bg-slate-600 text-white border-slate-600 shadow-sm'
                        : 'bg-[#7C3AED] text-white border-[#7C3AED] shadow-sm'
                      : isPast
                      ? 'bg-slate-50/80 dark:bg-[#0F172A]/60 border-slate-100 dark:border-[#1E293B] text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                      : eList.length > 0
                      ? 'bg-brand-50/70 dark:bg-brand-900/20 border-brand-200/80 dark:border-brand-800/50 hover:border-brand-400'
                      : 'bg-white dark:bg-[#111827]/60 border-slate-100 dark:border-[#263247] hover:border-brand-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`inline-flex items-center gap-1 text-xs sm:text-sm font-semibold tabular-nums ${
                        isSelected
                          ? 'text-white'
                          : isToday
                          ? 'text-[#7C3AED] dark:text-[#C4B5FD] underline underline-offset-4'
                          : isPast
                          ? 'text-slate-400 dark:text-[#64748B]'
                          : 'text-slate-700 dark:text-[#E2E8F0]'
                      }`}
                    >
                      {dayNum}
                      {isPast && (
                        <Lock
                          className={`w-2.5 h-2.5 ${
                            isSelected ? 'text-white/80' : 'text-slate-300 dark:text-[#475569]'
                          }`}
                        />
                      )}
                    </span>
                    {eList.length > 1 && (
                      <span
                        className={`text-[10px] font-bold px-1.5 rounded-full ${
                          isSelected
                            ? 'bg-white/25 text-white'
                            : isPast
                            ? 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                            : 'bg-[#7C3AED] text-white'
                        }`}
                      >
                        {eList.length}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 flex-wrap">
                    {eList.slice(0, 3).map((e) => (
                      <span
                        key={e.id}
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor: isSelected ? '#FFFFFF' : getMoodMeta(e.mood).color,
                        }}
                        title={e.title}
                      />
                    ))}
                    {tList.length > 0 && (
                      <span
                        className={`text-[10px] font-medium ml-auto hidden sm:inline ${
                          isSelected ? 'text-brand-100' : 'text-slate-400'
                        }`}
                      >
                        {tList.length}t
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 mt-5 pt-4 border-t border-slate-100 dark:border-[#263247] text-xs text-slate-500 dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED]" /> Selected Date
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-brand-100 border border-brand-300" /> Has Diary Entry
            </span>
            <span className="inline-flex items-center gap-1.5">
              Dots represent entry mood colours • <strong className="font-medium">t</strong> = tasks due
            </span>
          </div>
        </div>

        {/* Selected Date Detail Drawer */}
        <div className="xl:col-span-4 dt-card p-5 space-y-5">
          <div className="space-y-3 pb-4 border-b border-slate-100 dark:border-[#263247]">
            <div>
              <p className={`text-xs font-semibold uppercase tracking-wide ${
                isSelectedLocked
                  ? 'text-slate-500 dark:text-[#64748B]'
                  : 'text-[#7C3AED] dark:text-[#A78BFA]'
              }`}>
                {selectedDate === todayDateStr
                  ? 'Today'
                  : isSelectedLocked
                  ? 'Locked Date'
                  : 'Selected Date'}
              </p>
              <h3 className="text-lg font-bold text-[#111827] dark:text-[#F8FAFC] mt-0.5">
                {formatDisplayDate(selectedDate, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </h3>
            </div>

            {isSelectedLocked ? (
              <LockedDateBanner />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to={`/write?date=${selectedDate}`}
                  className="dt-btn-primary py-2 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Write Diary
                </Link>
                <Link
                  to={`/tasks?addDate=${selectedDate}`}
                  className="dt-btn-secondary py-2 text-xs"
                >
                  <Plus className="w-3.5 h-3.5 text-[#7C3AED]" />
                  Add Task
                </Link>
              </div>
            )}
          </div>

          {/* Diary entries for selected date */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wide">
              <BookText className="w-3.5 h-3.5" />
              Diary Entries ({dayEntries.length})
            </div>

            {dayEntries.length === 0 ? (
              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#111827]/70 p-4 text-xs text-slate-500 dark:text-[#94A3B8] space-y-2.5">
                <p>No diary entries written on this date.</p>
                {!isSelectedLocked && (
                  <Link to={`/write?date=${selectedDate}`} className="dt-btn-primary w-full py-2 text-xs">
                    <Plus className="w-3.5 h-3.5" /> Write entry for this day
                  </Link>
                )}
              </div>
            ) : (
              dayEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-200/80 dark:border-[#263247] p-3.5 hover:border-[#7C3AED]/50 transition space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setReaderEntry(entry)}
                      className="text-left text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] hover:text-[#7C3AED] dark:hover:text-[#C4B5FD] line-clamp-2"
                    >
                      {entry.title}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleFavorite(entry.id)}
                        className="p-1 text-slate-300 hover:text-amber-400"
                        aria-label="Toggle favourite"
                      >
                        <Star className={`w-3.5 h-3.5 ${entry.isFavorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                      {!isPastCalendarDate(entry.date, todayDateStr) && (
                        <Link
                          to={`/write/${entry.id}`}
                          className="p-1 text-slate-400 hover:text-[#7C3AED]"
                          aria-label="Edit entry"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8] line-clamp-2">
                    {getExcerpt(entry, 100)}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <CategoryBadge category={entry.category} size="xs" />
                    <MoodBadge mood={entry.mood} size="xs" />
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Tasks due */}
          {dayTasks.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-[#263247]">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wide">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Tasks Due ({dayTasks.length})
              </div>
              {dayTasks
                .slice()
                .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99'))
                .map((t) => {
                  const sched = formatTaskSchedule(t);
                  return (
                    <Link
                      key={t.id}
                      to="/tasks"
                      className="flex flex-col gap-1 rounded-xl bg-[#F8FAFC] dark:bg-[#111827]/70 px-3 py-2 text-xs hover:bg-brand-50 dark:hover:bg-[#1E293B] transition"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            t.status === 'completed'
                              ? 'bg-emerald-500'
                              : t.status === 'in_progress'
                              ? 'bg-blue-500'
                              : t.status === 'on_hold'
                              ? 'bg-purple-500'
                              : 'bg-amber-500'
                          }`}
                        />
                        <span
                          className={`truncate flex-1 ${
                            t.status === 'completed'
                              ? 'line-through text-slate-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {t.title}
                        </span>
                      </div>
                      {sched && (
                        <div className="flex items-center gap-1 pl-4 text-[10px] text-[#7C3AED] dark:text-[#C4B5FD] font-medium tabular-nums">
                          <Clock className="w-2.5 h-2.5 shrink-0" />
                          <span>
                            {sched.range}
                            {sched.durationShort ? ` · Duration: ${sched.durationShort}` : ''}
                          </span>
                        </div>
                      )}
                    </Link>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      <EntryReaderModal
        entry={readerEntry ? entries.find((e) => e.id === readerEntry.id) || readerEntry : null}
        open={Boolean(readerEntry)}
        onClose={() => setReaderEntry(null)}
        onToggleFavorite={toggleFavorite}
        onDelete={deleteEntry}
      />
    </div>
  );
}
