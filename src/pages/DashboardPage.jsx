import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookText,
  Flame,
  CheckCircle2,
  Clock,
  PenSquare,
  History,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Lock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  addDays,
  calculateStreaks,
  formatClock,
  formatFullDateInTz,
  formatShortDate,
  formatWeekdayShort,
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  getGreeting,
  toDateStr,
} from '../lib/dateUtils';
import { getOnThisDayMemories } from '../lib/onThisDay';
import { getExcerpt } from '../lib/sanitize';
import { EntryCard } from '../components/diary/EntryCard';
import { EntryReaderModal } from '../components/diary/EntryReaderModal';
import { CategoryBadge, MoodBadge } from '../components/diary/MoodBadge';
import { LocalImportBanner } from '../components/ui/LocalImportBanner';
import { EmptyState } from '../components/ui/EmptyState';
import { formatTaskSchedule } from '../lib/timeUtils';

export function DashboardPage() {
  const { user, entries, tasks, preferences, todayDateStr, toggleFavorite, deleteEntry } = useApp();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());
  const [selectedEntry, setSelectedEntry] = useState(null);

  const tz = preferences.timezone;

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const publishedEntries = useMemo(
    () => entries.filter((e) => e.status !== 'draft'),
    [entries]
  );

  const streaks = useMemo(
    () => calculateStreaks(entries, todayDateStr),
    [entries, todayDateStr]
  );

  const completedTasksCount = useMemo(
    () => tasks.filter((t) => t.status === 'completed').length,
    [tasks]
  );
  const pendingTasksCount = useMemo(
    () => tasks.filter((t) => t.status !== 'completed').length,
    [tasks]
  );

  const upcomingTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'completed')
        .sort((a, b) => {
          const dA = a.dueDate || '9999-12-31';
          const dB = b.dueDate || '9999-12-31';
          if (dA !== dB) return dA.localeCompare(dB);
          return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');
        })
        .slice(0, 4),
    [tasks]
  );

  const otdResult = useMemo(
    () =>
      getOnThisDayMemories(entries, todayDateStr, {
        includeLeapDayOnFeb28: preferences.includeLeapDayOnFeb28,
      }),
    [entries, todayDateStr, preferences.includeLeapDayOnFeb28]
  );

  const recentEntries = useMemo(
    () =>
      [...entries]
        .sort((a, b) => {
          if (b.date !== a.date) return b.date.localeCompare(a.date);
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        })
        .slice(0, 4),
    [entries]
  );

  // Weekly productivity (last 7 local calendar days)
  const weeklyData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const dateStr = addDays(todayDateStr, -i);
      const entryCount = publishedEntries.filter((e) => e.date === dateStr).length;
      const doneCount = tasks.filter(
        (t) =>
          t.status === 'completed' &&
          (t.completedAt?.slice(0, 10) === dateStr || t.dueDate === dateStr)
      ).length;
      days.push({
        day: formatWeekdayShort(dateStr),
        date: dateStr,
        Entries: entryCount,
        Tasks: doneCount,
      });
    }
    return days;
  }, [todayDateStr, publishedEntries, tasks]);

  // Mini monthly calendar state
  const [calMonth, setCalMonth] = useState(() => ({
    year: Number(todayDateStr.slice(0, 4)),
    month: Number(todayDateStr.slice(5, 7)),
  }));

  const entryDatesSet = useMemo(
    () => new Set(publishedEntries.map((e) => e.date)),
    [publishedEntries]
  );

  const miniCalDays = useMemo(() => {
    const total = getDaysInMonth(calMonth.year, calMonth.month);
    const first = getFirstWeekdayOfMonth(calMonth.year, calMonth.month);
    const cells = [];
    for (let i = 0; i < first; i += 1) cells.push(null);
    for (let d = 1; d <= total; d += 1) {
      cells.push(toDateStr(calMonth.year, calMonth.month, d));
    }
    return cells;
  }, [calMonth]);

  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(calMonth.year, calMonth.month - 1, 15)));

  const shiftMonth = (delta) => {
    setCalMonth((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 15));
      return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
    });
  };

  const firstName = (user?.name || 'there').split(' ')[0];

  const kpis = [
    {
      label: 'Total Entries',
      value: publishedEntries.length,
      sub: `${entries.filter((e) => e.status === 'draft').length} drafts saved`,
      icon: BookText,
      iconBg: 'bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-300',
      to: '/search',
    },
    {
      label: 'Writing Streak',
      value: `${streaks.currentStreak} days`,
      sub: `Best: ${streaks.longestStreak} days`,
      icon: Flame,
      iconBg: 'bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-300',
      to: '/analytics',
    },
    {
      label: 'Completed Tasks',
      value: completedTasksCount,
      sub: `${Math.round((completedTasksCount / Math.max(tasks.length, 1)) * 100)}% completion rate`,
      icon: CheckCircle2,
      iconBg: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-300',
      to: '/tasks',
    },
    {
      label: 'Pending Tasks',
      value: pendingTasksCount,
      sub: `${tasks.filter((t) => t.status === 'in_progress').length} in progress`,
      icon: Clock,
      iconBg: 'bg-sky-50 dark:bg-sky-900/30 text-sky-600 dark:text-sky-300',
      to: '/tasks',
    },
  ];

  return (
    <div className="space-y-6">
      <LocalImportBanner />

      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            {getGreeting(tz)}, {firstName}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-slate-400 mt-1.5">
            <span>{formatFullDateInTz(tz, now)}</span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
              {formatClock(tz, now)}
            </span>
            <span className="inline-flex items-center gap-1 text-xs rounded-full bg-white dark:bg-navy-850 border border-slate-200/70 dark:border-slate-800 px-2.5 py-0.5">
              <Globe2 className="w-3 h-3 text-brand-500" />
              {tz}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Link to="/on-this-day" className="dt-btn-secondary">
            <History className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            On This Day
          </Link>
          <Link to="/write" className="dt-btn-primary">
            <PenSquare className="w-4 h-4" />
            Quick Diary Entry
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} to={kpi.to} className="dt-card-hover p-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {kpi.label}
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                  {kpi.value}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{kpi.sub}</p>
              </div>
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${kpi.iconBg}`}>
                <Icon className="w-5 h-5" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* On This Day Spotlight */}
      <section className="dt-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                On This Day
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {otdResult.memories.length > 0
                  ? `${otdResult.memories.length} memories from previous years on ${formatShortDate(todayDateStr).replace(/\s+\d{4}$/, '')}`
                  : 'No memories recorded on this date in previous years yet.'}
              </p>
            </div>
          </div>
          <Link
            to="/on-this-day"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 dark:text-brand-400 hover:underline"
          >
            Explore all memories
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {otdResult.memories.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {otdResult.memories.slice(0, 3).map((mem) => (
              <div
                key={mem.id}
                onClick={() => setSelectedEntry(mem)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedEntry(mem)}
                className="rounded-2xl border border-brand-200/70 dark:border-brand-800/40 bg-brand-50/40 dark:bg-navy-900/60 p-4 hover:border-brand-400 dark:hover:border-brand-600 transition cursor-pointer flex flex-col"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center rounded-full bg-brand-600 text-white text-[11px] font-semibold px-2.5 py-0.5 tabular-nums">
                    {mem.yearsAgoLabel}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatShortDate(mem.date)}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">
                  {mem.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2 flex-1 leading-relaxed">
                  {getExcerpt(mem, 110)}
                </p>
                <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-brand-200/50 dark:border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <CategoryBadge category={mem.category} size="xs" />
                    <MoodBadge mood={mem.mood} size="xs" />
                  </div>
                  <span className="text-xs font-medium text-brand-700 dark:text-brand-300">
                    View
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-lavender-50 dark:bg-navy-900/50 p-5 text-sm text-slate-500 dark:text-slate-400 flex items-center justify-between gap-4">
            <span>Write today’s entry so your future self has a memory waiting next year.</span>
            <Link to="/on-this-day" className="dt-btn-secondary shrink-0">
              Try Date Simulator
            </Link>
          </div>
        )}
      </section>

      {/* Middle Row: Weekly Chart + Mini Activity Calendar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 dt-card p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Weekly Productivity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Diary entries recorded vs tasks completed over the past 7 days
              </p>
            </div>
            <Link to="/analytics" className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline">
              Full Analytics
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(124,58,237,0.06)' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 8px 24px -8px rgba(15,23,42,0.12)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Entries" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Bar dataKey="Tasks" fill="#A78BFA" radius={[6, 6, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Mini Monthly Activity Calendar */}
        <div className="xl:col-span-4 dt-card p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {monthLabel}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-500"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-500"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400 mb-2">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center flex-1">
            {miniCalDays.map((dateStr, idx) => {
              if (!dateStr) return <div key={`empty-${idx}`} />;
              const hasEntry = entryDatesSet.has(dateStr);
              const isToday = dateStr === todayDateStr;
              const isPast = dateStr < todayDateStr;
              const dayNum = Number(dateStr.slice(8, 10));
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => navigate(`/calendar?date=${dateStr}`)}
                  title={isPast ? 'Past date (locked — read only)' : undefined}
                  className={`relative h-9 rounded-xl text-xs font-medium tabular-nums transition flex flex-col items-center justify-center ${
                    isToday
                      ? 'bg-brand-600 text-white shadow-sm'
                      : isPast
                      ? 'bg-slate-50/70 dark:bg-[#0F172A]/50 text-slate-400 dark:text-[#64748B] hover:bg-slate-100 dark:hover:bg-navy-800'
                      : hasEntry
                      ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-200 hover:bg-brand-100 dark:hover:bg-brand-900/50'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800'
                  }`}
                >
                  {dayNum}
                  {isPast && !hasEntry && (
                    <Lock className="absolute top-0.5 right-0.5 w-2 h-2 text-slate-300 dark:text-[#475569]" />
                  )}
                  {hasEntry && !isToday && (
                    <span className="absolute bottom-1 w-1 h-1 rounded-full bg-brand-600 dark:bg-brand-400" />
                  )}
                </button>
              );
            })}
          </div>
          <Link
            to="/calendar"
            className="mt-4 text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline self-center"
          >
            Open interactive calendar →
          </Link>
        </div>
      </div>

      {/* Upcoming Tasks */}
      {upcomingTasks.length > 0 && (
        <section className="dt-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Upcoming Tasks
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Next scheduled tasks sorted by due date and starting time
              </p>
            </div>
            <Link to="/tasks" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline">
              Open Work Tracker
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {upcomingTasks.map((t) => {
              const sched = formatTaskSchedule(t);
              return (
                <Link
                  key={t.id}
                  to="/tasks"
                  className="rounded-xl border border-slate-200/70 dark:border-[#263247] bg-[#F8FAFC] dark:bg-[#111827] hover:border-[#7C3AED]/40 p-3.5 flex items-start justify-between gap-3 transition"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
                      {t.title}
                    </div>
                    {sched ? (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7C3AED] dark:text-[#C4B5FD] tabular-nums">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>
                          {sched.range}
                          {sched.durationShort ? ` · Duration: ${sched.durationShort}` : ''}
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">No time scheduled</div>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] tabular-nums shrink-0">
                    {t.dueDate ? formatShortDate(t.dueDate) : 'No date'}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Diary Entries */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Recent Diary Entries
          </h2>
          <Link
            to="/search"
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 dark:text-brand-400 hover:underline"
          >
            View all
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        {recentEntries.length === 0 ? (
          <div className="dt-card">
            <EmptyState
              icon={PenSquare}
              title="Your diary is ready for its first entry"
              description="Start recording today’s work, thoughts, and personal moments. Every entry syncs securely across your devices."
              action={
                <Link to="/write" className="dt-btn-primary">
                  <PenSquare className="w-4 h-4" />
                  Write your first entry
                </Link>
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {recentEntries.map((entry) => (
              <EntryCard
                key={entry.id}
                entry={entry}
                onOpen={setSelectedEntry}
                onToggleFavorite={toggleFavorite}
              />
            ))}
          </div>
        )}
      </section>

      <EntryReaderModal
        entry={selectedEntry ? entries.find((e) => e.id === selectedEntry.id) || selectedEntry : null}
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        onToggleFavorite={toggleFavorite}
        onDelete={deleteEntry}
      />
    </div>
  );
}
