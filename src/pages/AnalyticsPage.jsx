import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { Flame, Trophy, BookText, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATEGORIES, MOODS } from '../lib/constants';
import { addDays, calculateStreaks, formatShortDate, formatWeekdayShort, toDateStr } from '../lib/dateUtils';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function AnalyticsPage() {
  const { entries, tasks, todayDateStr } = useApp();
  const published = useMemo(() => entries.filter((e) => e.status !== 'draft'), [entries]);

  const availableYears = useMemo(() => {
    const years = new Set(published.map((e) => e.year));
    years.add(Number(todayDateStr.slice(0, 4)));
    return Array.from(years).sort((a, b) => b - a);
  }, [published, todayDateStr]);

  const [selectedYear, setSelectedYear] = useState('all');

  const scopedEntries = useMemo(() => {
    if (selectedYear === 'all') return published;
    return published.filter((e) => e.year === Number(selectedYear));
  }, [published, selectedYear]);

  const streaks = useMemo(() => calculateStreaks(entries, todayDateStr), [entries, todayDateStr]);

  const taskRate = useMemo(() => {
    if (!tasks.length) return 0;
    return Math.round((tasks.filter((t) => t.status === 'completed').length / tasks.length) * 100);
  }, [tasks]);

  // Monthly entry counts
  const monthlyData = useMemo(() => {
    const counts = Array(12).fill(0);
    for (const e of scopedEntries) {
      const mIdx = Number(e.date.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) counts[mIdx] += 1;
    }
    return MONTH_LABELS.map((month, idx) => ({ month, Entries: counts[idx] }));
  }, [scopedEntries]);

  // Weekly productivity (14 days trend)
  const productivityData = useMemo(() => {
    const arr = [];
    for (let i = 13; i >= 0; i -= 1) {
      const d = addDays(todayDateStr, -i);
      const entryCount = published.filter((e) => e.date === d).length;
      const doneCount = tasks.filter(
        (t) => t.status === 'completed' && (t.completedAt?.slice(0, 10) === d || t.dueDate === d)
      ).length;
      arr.push({
        label: i === 0 ? 'Today' : `${formatWeekdayShort(d)} ${d.slice(8, 10)}`,
        Entries: entryCount,
        CompletedTasks: doneCount,
      });
    }
    return arr;
  }, [todayDateStr, published, tasks]);

  // Mood distribution
  const moodData = useMemo(() => {
    return MOODS.map((m) => ({
      name: m.label,
      value: scopedEntries.filter((e) => e.mood === m.id).length,
      color: m.color,
    })).filter((m) => m.value > 0);
  }, [scopedEntries]);

  // Category distribution
  const categoryData = useMemo(() => {
    return CATEGORIES.map((c) => ({
      name: c.label,
      count: scopedEntries.filter((e) => e.category === c.id).length,
      color: c.color,
    })).sort((a, b) => b.count - a.count);
  }, [scopedEntries]);

  // Yearly Activity Heatmap (calendar year selected, or current year when "all")
  const heatmapYear = selectedYear === 'all' ? Number(todayDateStr.slice(0, 4)) : Number(selectedYear);
  const heatmapData = useMemo(() => {
    const counts = new Map();
    published.forEach((e) => {
      if (e.year === heatmapYear) counts.set(e.date, (counts.get(e.date) || 0) + 1);
    });

    const weeks = [];
    let cursor = toDateStr(heatmapYear, 1, 1);
    const end = toDateStr(heatmapYear, 12, 31);
    const startWeekday = new Date(Date.UTC(heatmapYear, 0, 1)).getUTCDay();
    let currentWeek = Array(startWeekday).fill(null);

    while (cursor <= end) {
      currentWeek.push({ date: cursor, count: counts.get(cursor) || 0 });
      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
      cursor = addDays(cursor, 1);
    }
    if (currentWeek.length) {
      while (currentWeek.length < 7) currentWeek.push(null);
      weeks.push(currentWeek);
    }
    return weeks;
  }, [published, heatmapYear]);

  const heatCellColor = (count) => {
    if (count === 0) return 'bg-slate-100 dark:bg-navy-800';
    if (count === 1) return 'bg-brand-300 dark:bg-brand-700';
    if (count === 2) return 'bg-brand-500 dark:bg-brand-500';
    return 'bg-brand-700 dark:bg-brand-400';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Patterns across your writing habits, moods, categories, and task execution.
          </p>
        </div>

        <select
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          className="dt-input w-auto self-start sm:self-auto"
          aria-label="Filter analytics by year"
        >
          <option value="all">All Time</option>
          {availableYears.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: 'Current Streak', value: `${streaks.currentStreak} days`, icon: Flame, tone: 'text-amber-600 bg-amber-50 dark:bg-amber-900/30 dark:text-amber-300' },
          { label: 'Longest Streak', value: `${streaks.longestStreak} days`, icon: Trophy, tone: 'text-brand-600 bg-brand-50 dark:bg-brand-900/30 dark:text-brand-300' },
          { label: 'Entries Recorded', value: scopedEntries.length, icon: BookText, tone: 'text-sky-600 bg-sky-50 dark:bg-sky-900/30 dark:text-sky-300' },
          { label: 'Task Completion', value: `${taskRate}%`, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 dark:text-emerald-300' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="dt-card p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {card.label}
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums">
                  {card.value}
                </p>
              </div>
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${card.tone}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Yearly Activity Heatmap */}
      <div className="dt-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Yearly Writing Heatmap ({heatmapYear})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hover any square to inspect the date and number of entries written.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Less</span>
            <span className="w-3 h-3 rounded-[3px] bg-slate-100 dark:bg-navy-800" />
            <span className="w-3 h-3 rounded-[3px] bg-brand-300 dark:bg-brand-700" />
            <span className="w-3 h-3 rounded-[3px] bg-brand-500" />
            <span className="w-3 h-3 rounded-[3px] bg-brand-700 dark:bg-brand-400" />
            <span>More</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="inline-flex gap-1">
            {heatmapData.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-1">
                {week.map((cell, di) =>
                  cell ? (
                    <div
                      key={cell.date}
                      title={`${formatShortDate(cell.date)}: ${cell.count} ${cell.count === 1 ? 'entry' : 'entries'}`}
                      className={`w-3 h-3 rounded-[3px] transition-transform hover:scale-125 ${heatCellColor(cell.count)}`}
                    />
                  ) : (
                    <div key={`empty-${wi}-${di}`} className="w-3 h-3" />
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Monthly Entries */}
        <div className="xl:col-span-7 dt-card p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Monthly Diary Entry Count
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Distribution of entries recorded by month ({selectedYear === 'all' ? 'All Time' : selectedYear})
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="Entries" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Mood Analysis */}
        <div className="xl:col-span-5 dt-card p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Mood Analysis
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Emotional tone across your diary entries
          </p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={moodData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {moodData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 mt-2">
            {moodData.map((m) => (
              <span key={m.name} className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                {m.name} ({m.value})
              </span>
            ))}
          </div>
        </div>

        {/* 14-day Productivity Trend */}
        <div className="xl:col-span-7 dt-card p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Productivity Trend (Last 14 Days)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Daily rhythm of diary entries and completed work tasks
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={productivityData}>
                <defs>
                  <linearGradient id="dtPurpleFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#7C3AED" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} interval={2} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Area type="monotone" dataKey="Entries" stroke="#7C3AED" strokeWidth={2.5} fill="url(#dtPurpleFill)" />
                <Area type="monotone" dataKey="CompletedTasks" name="Completed Tasks" stroke="#10B981" strokeWidth={2} fillOpacity={0} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Distribution */}
        <div className="xl:col-span-5 dt-card p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Category Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Topics you write about most frequently
          </p>
          <div className="space-y-3.5">
            {categoryData.map((cat) => {
              const max = Math.max(...categoryData.map((c) => c.count), 1);
              return (
                <div key={cat.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{cat.name}</span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">{cat.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-navy-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${(cat.count / max) * 100}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
