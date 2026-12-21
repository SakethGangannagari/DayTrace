import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  History,
  CalendarDays,
  RotateCcw,
  Sparkles,
  Image as ImageIcon,
  ArrowUpRight,
  Star,
  Info,
  PenSquare,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDisplayDate, formatMonthDayLabel } from '../lib/dateUtils';
import { getOnThisDayMemories } from '../lib/onThisDay';
import { fetchOnThisDayApi } from '../lib/apiService';
import { getExcerpt } from '../lib/sanitize';
import { CategoryBadge, MoodBadge } from '../components/diary/MoodBadge';
import { EntryReaderModal } from '../components/diary/EntryReaderModal';
import { EmptyState } from '../components/ui/EmptyState';

export function OnThisDayPage() {
  const {
    authUser,
    entries,
    preferences,
    todayDateStr,
    toggleFavorite,
    deleteEntry,
    updatePreferences,
  } = useApp();

  const [targetDate, setTargetDate] = useState(todayDateStr);
  const [selectedMemory, setSelectedMemory] = useState(null);
  const [queriedEntries, setQueriedEntries] = useState(null);

  useEffect(() => {
    setTargetDate(todayDateStr);
  }, [todayDateStr]);

  // Run indexed MySQL query (month_day = MM-DD, entry_year < targetYear)
  useEffect(() => {
    let active = true;
    if (!authUser?.uid) {
      setQueriedEntries(null);
      return undefined;
    }
    fetchOnThisDayApi(targetDate, preferences.includeLeapDayOnFeb28)
      .then((res) => {
        if (active && Array.isArray(res?.entries)) setQueriedEntries(res.entries);
      })
      .catch(() => {
        if (active) setQueriedEntries(null);
      });
    return () => {
      active = false;
    };
  }, [authUser?.uid, targetDate, preferences.includeLeapDayOnFeb28, entries.length]);

  const isSimulating = targetDate !== todayDateStr;

  const sourceEntries = useMemo(() => {
    if (!queriedEntries) return entries;
    const liveById = new Map(entries.map((e) => [e.id, e]));
    return queriedEntries.map((doc) => liveById.get(doc.id) || doc);
  }, [queriedEntries, entries]);

  const result = useMemo(
    () =>
      getOnThisDayMemories(sourceEntries, targetDate, {
        includeLeapDayOnFeb28: preferences.includeLeapDayOnFeb28,
      }),
    [sourceEntries, targetDate, preferences.includeLeapDayOnFeb28]
  );

  // Also count how many entries exist in the target year on same MM-DD so we can transparently show exclusion!
  const excludedCurrentYearCount = useMemo(() => {
    const targetYear = Number(targetDate.slice(0, 4));
    return entries.filter(
      (e) =>
        e.status !== 'draft' &&
        e.monthDay === result.monthDay &&
        Number(e.year) === targetYear
    ).length;
  }, [entries, targetDate, result.monthDay]);

  const simulationPresets = [
    { label: `Today (${formatMonthDayLabel(todayDateStr)} ${todayDateStr.slice(0, 4)})`, date: todayDateStr },
    { label: '19 Dec 2027 (Example)', date: '2027-12-19' },
    { label: '29 Feb 2028 (Leap Year)', date: '2028-02-29' },
    { label: '28 Feb 2027 (Non-Leap)', date: '2027-02-28' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 px-3 py-1 text-xs font-semibold mb-2">
            <History className="w-3.5 h-3.5" />
            Core Memory Engine
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            On This Day
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Rediscovering diary entries written on{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {formatMonthDayLabel(targetDate)}
            </span>{' '}
            in previous years. Timezone:{' '}
            <span className="font-medium text-brand-600 dark:text-brand-400">
              {preferences.timezone}
            </span>
          </p>
        </div>

        <Link to="/write" className="dt-btn-primary self-start lg:self-auto">
          <PenSquare className="w-4 h-4" />
          Write Today’s Memory
        </Link>
      </div>

      {/* Simulated Date Bar for Testing */}
      <div className="dt-card p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-navy-900 dark:bg-brand-600 text-white flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isSimulating ? 'Simulated Date Active' : 'Active Calendar Date'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Querying <code className="text-brand-600 dark:text-brand-400">monthDay == "{result.monthDay}"</code> with{' '}
                <code className="text-brand-600 dark:text-brand-400">year &lt; {targetDate.slice(0, 4)}</code>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={targetDate}
              onChange={(e) => e.target.value && setTargetDate(e.target.value)}
              className="dt-input w-auto py-2 tabular-nums"
              aria-label="Simulate date for On This Day"
            />
            {isSimulating && (
              <button
                type="button"
                onClick={() => setTargetDate(todayDateStr)}
                className="dt-btn-secondary py-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Today
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mr-1">
            Quick Test Presets:
          </span>
          {simulationPresets.map((preset) => {
            const active = targetDate === preset.date;
            return (
              <button
                key={preset.date}
                type="button"
                onClick={() => setTargetDate(preset.date)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-brand-600 text-white'
                    : 'bg-lavender-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300 hover:bg-brand-100 dark:hover:bg-brand-900/40'
                }`}
              >
                {preset.label}
              </button>
            );
          })}

          <label className="ml-auto inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={preferences.includeLeapDayOnFeb28}
              onChange={(e) =>
                updatePreferences({ includeLeapDayOnFeb28: e.target.checked })
              }
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Show Feb 29 memories on Feb 28 (non-leap years)
          </label>
        </div>
      </div>

      {/* Transparency Info Banner */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-brand-50/70 dark:bg-brand-900/20 border border-brand-200/70 dark:border-brand-800/40 px-4 py-3 text-xs text-brand-800 dark:text-brand-200">
        <Info className="w-4 h-4 shrink-0" />
        <span>
          Found <strong>{result.memories.length}</strong>{' '}
          {result.memories.length === 1 ? 'memory' : 'memories'} across{' '}
          <strong>{result.groupedByYear.length}</strong> previous{' '}
          {result.groupedByYear.length === 1 ? 'year' : 'years'}.
          {excludedCurrentYearCount > 0 && (
            <>
              {' '}
              ({excludedCurrentYearCount} current-year {targetDate.slice(0, 4)}{' '}
              {excludedCurrentYearCount === 1 ? 'entry' : 'entries'} excluded as required.)
            </>
          )}
          {result.leapDayFallbackActive && (
            <> Leap-year rule active: including prior February 29 memories.</>
          )}
        </span>
      </div>

      {/* Memory Timeline */}
      {result.groupedByYear.length === 0 ? (
        <div className="dt-card">
          <EmptyState
            icon={Sparkles}
            title={`No memories from previous years on ${formatMonthDayLabel(targetDate)}`}
            description="Entries written on this exact date and month in earlier years will automatically appear here. Write an entry today to build memories for future years."
            action={
              <Link to={`/write?date=${targetDate}`} className="dt-btn-primary">
                <PenSquare className="w-4 h-4" />
                Create Entry for {formatDisplayDate(targetDate, { day: 'numeric', month: 'short' })}
              </Link>
            }
          />
        </div>
      ) : (
        <div className="relative space-y-8 pl-4 sm:pl-6 before:content-[''] before:absolute before:left-[11px] sm:before:left-[15px] before:top-4 before:bottom-4 before:w-px before:bg-brand-200 dark:before:bg-brand-800/60">
          {result.groupedByYear.map((group) => (
            <section key={group.year} className="relative">
              {/* Timeline dot */}
              <span className="absolute -left-[22px] sm:-left-[27px] top-1.5 w-3.5 h-3.5 rounded-full bg-brand-600 ring-4 ring-lavender-100 dark:ring-navy-950" />

              <div className="flex flex-wrap items-center gap-3 mb-4">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {group.year}
                </h2>
                <span className="inline-flex items-center rounded-full bg-brand-600 text-white text-xs font-semibold px-3 py-0.5 tabular-nums">
                  {group.yearsAgoLabel}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {group.entries.length} {group.entries.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {group.entries.map((mem) => (
                  <article
                    key={mem.id}
                    className="dt-card-hover overflow-hidden flex flex-col"
                  >
                    {mem.photos?.length > 0 && (
                      <div className="relative h-48 bg-lavender-50 dark:bg-navy-900 overflow-hidden">
                        <img
                          src={mem.photos[0].url}
                          alt={mem.photos[0].caption || mem.title}
                          className="w-full h-full object-cover"
                        />
                        {mem.photos.length > 1 && (
                          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-navy-950/75 text-white text-[11px] font-medium px-2.5 py-1">
                            <ImageIcon className="w-3 h-3" />+{mem.photos.length - 1} more
                          </span>
                        )}
                      </div>
                    )}

                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatDisplayDate(mem.date)}
                          </span>
                          {mem.isLeapDayFallback && (
                            <span className="rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 text-[11px] font-semibold">
                              Leap Day Memory
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(mem.id)}
                          aria-label={mem.isFavorite ? 'Remove favourite' : 'Mark favourite'}
                          className="p-1 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-900/20"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              mem.isFavorite
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                        </button>
                      </div>

                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                        {mem.title}
                      </h3>

                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed line-clamp-3 flex-1">
                        {getExcerpt(mem, 180)}
                      </p>

                      <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <CategoryBadge category={mem.category} size="xs" />
                          <MoodBadge mood={mem.mood} size="xs" />
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedMemory(mem)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 dark:bg-brand-900/30 hover:bg-brand-100 dark:hover:bg-brand-900/50 text-brand-700 dark:text-brand-300 text-xs font-semibold px-3.5 py-2 transition"
                        >
                          View full memory
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <EntryReaderModal
        entry={
          selectedMemory
            ? {
                ...(entries.find((e) => e.id === selectedMemory.id) || selectedMemory),
                yearsAgoLabel: selectedMemory.yearsAgoLabel,
                isLeapDayFallback: selectedMemory.isLeapDayFallback,
              }
            : null
        }
        open={Boolean(selectedMemory)}
        onClose={() => setSelectedMemory(null)}
        onToggleFavorite={toggleFavorite}
        onDelete={deleteEntry}
      />
    </div>
  );
}
