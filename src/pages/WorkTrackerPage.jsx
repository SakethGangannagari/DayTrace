import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  LayoutList,
  Columns3,
  CheckCircle2,
  Circle,
  Pencil,
  Trash2,
  Calendar,
  History,
  Search,
  AlertCircle,
  PauseCircle,
  LoaderCircle,
  CircleDashed,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  CalendarRange,
  ListFilter,
  X,
  Clock,
  Lock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  CATEGORIES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  getPriorityMeta,
  getStatusMeta,
  isTaskOverdue,
} from '../lib/constants';
import {
  LOCKED_DATE_MESSAGE,
  addDays,
  diffDays,
  formatDisplayDate,
  formatShortDate,
  getDaysInMonth,
  isPastCalendarDate,
  parseDateStr,
  toDateStr,
} from '../lib/dateUtils';
import { fetchTasksApi } from '../lib/apiService';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { CustomDatePicker } from '../components/ui/CustomDatePicker';
import { CustomTimePicker } from '../components/ui/CustomTimePicker';
import { LockedDateBanner } from '../components/ui/LockedDateBanner';
import { calculateTaskDuration, formatTaskSchedule } from '../lib/timeUtils';
import { CategoryBadge } from '../components/diary/MoodBadge';
import { StatusDropdown } from '../components/tasks/StatusDropdown';
import { TaskProgressControl } from '../components/tasks/TaskProgressControl';
import { TaskDateCalendarPopover } from '../components/tasks/TaskDateCalendarPopover';

const QUICK_PERCENTS = [0, 25, 50, 75, 100];
const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };

function getWeekBoundsMonToSun(anchorDateStr) {
  const p = parseDateStr(anchorDateStr);
  if (!p) return { start: anchorDateStr, end: anchorDateStr };
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0));
  const jsDay = dt.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffFromMon = jsDay === 0 ? -6 : 1 - jsDay;
  const start = addDays(anchorDateStr, diffFromMon);
  const end = addDays(start, 6);
  return { start, end };
}

function getMonthBounds(anchorDateStr) {
  const p = parseDateStr(anchorDateStr);
  if (!p) return { start: anchorDateStr, end: anchorDateStr };
  const lastDay = getDaysInMonth(p.year, p.month);
  return {
    start: toDateStr(p.year, p.month, 1),
    end: toDateStr(p.year, p.month, lastDay),
  };
}

function shiftMonthDate(anchorDateStr, delta) {
  const p = parseDateStr(anchorDateStr);
  if (!p) return anchorDateStr;
  const dt = new Date(Date.UTC(p.year, p.month - 1 + delta, 15));
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  return toDateStr(y, m, 1);
}

function formatWeekLabel(start, end) {
  const s = formatDisplayDate(start, { day: 'numeric', month: 'short' });
  const e = formatDisplayDate(end, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${s} – ${e}`;
}

function getDueBadge(task, todayDateStr) {
  if (task.status === 'completed') {
    return {
      label: 'Completed',
      tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    };
  }
  if (!task.dueDate) return null;
  const delta = diffDays(task.dueDate, todayDateStr);
  if (delta < 0) {
    const overdueDays = Math.abs(delta);
    return {
      label: `Overdue by ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'}`,
      tone: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300 font-semibold',
    };
  }
  if (delta === 0) {
    return {
      label: 'Due Today',
      tone: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 font-semibold',
    };
  }
  if (delta === 1) {
    return {
      label: 'Due Tomorrow',
      tone: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 font-medium',
    };
  }
  return {
    label: formatShortDate(task.dueDate),
    tone: 'text-slate-500 dark:text-[#94A3B8]',
    plain: true,
  };
}

function CircularProgressRing({ percentage, size = 108, strokeWidth = 9 }) {
  const safePct = Number.isFinite(percentage) ? Math.min(100, Math.max(0, percentage)) : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safePct / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-100 dark:text-[#263247]"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#10B981"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums leading-none">
          {safePct}%
        </span>
        <span className="text-[10px] font-medium text-slate-400 dark:text-[#94A3B8] mt-1">
          Done
        </span>
      </div>
    </div>
  );
}

const TASK_REMINDER_OPTIONS = [
  { id: 'none', label: 'No reminder' },
  { id: 'at_start', label: 'At starting time' },
  { id: '5m', label: '5 minutes before' },
  { id: '10m', label: '10 minutes before' },
  { id: '15m', label: '15 minutes before' },
  { id: '30m', label: '30 minutes before' },
  { id: '1h', label: '1 hour before' },
  { id: '1d', label: '1 day before' },
  { id: 'custom', label: 'Custom time' },
];

function TaskFormModal({ open, onClose, initialTask, defaultDate, todayDateStr, onSave }) {
  const [title, setTitle] = useState(initialTask?.title || '');
  const [description, setDescription] = useState(initialTask?.description || '');
  const [status, setStatus] = useState(initialTask?.status || 'pending');
  const [progressPercentage, setProgressPercentage] = useState(() => {
    if (!initialTask) return 0;
    if (initialTask.progressPercentage !== null && initialTask.progressPercentage !== undefined) {
      return initialTask.progressPercentage;
    }
    if (initialTask.status === 'completed') return 100;
    if (initialTask.status === 'pending') return 0;
    return null;
  });
  const [priority, setPriority] = useState(initialTask?.priority || 'medium');
  const [dueDate, setDueDate] = useState(
    initialTask ? initialTask.dueDate || '' : defaultDate || ''
  );
  const [startTime, setStartTime] = useState(initialTask?.startTime || '');
  const [endTime, setEndTime] = useState(initialTask?.endTime || '');
  const [reminderOption, setReminderOption] = useState(initialTask?.reminderOption || 'none');
  const [reminderCustomTime, setReminderCustomTime] = useState(
    initialTask?.reminderCustomTime || ''
  );
  const [startTimeValid, setStartTimeValid] = useState(true);
  const [endTimeValid, setEndTimeValid] = useState(true);
  const [remTimeValid, setRemTimeValid] = useState(true);
  const [dateValidation, setDateValidation] = useState({ valid: true, error: '', raw: '' });
  const [category, setCategory] = useState(initialTask?.category || 'work');
  const [error, setError] = useState('');

  const durationInfo = useMemo(
    () => calculateTaskDuration(startTime, endTime),
    [startTime, endTime]
  );

  const handleStatusChange = (nextStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'completed') setProgressPercentage(100);
    else if (nextStatus === 'pending') setProgressPercentage(0);
  };

  const handleProgressChange = (nextPct) => {
    setProgressPercentage(nextPct);
    if (nextPct === 0) setStatus('pending');
    else if (nextPct === 100) setStatus('completed');
    else setStatus('in_progress');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }
    if (!dateValidation.valid) {
      setError(dateValidation.error || 'Please enter a valid Due Date (DD-MM-YYYY) or clear it.');
      return;
    }
    if (dueDate && isPastCalendarDate(dueDate, todayDateStr)) {
      setError(LOCKED_DATE_MESSAGE);
      return;
    }
    if (!startTimeValid || !endTimeValid || (reminderOption === 'custom' && !remTimeValid)) {
      setError('Please enter valid task times in 12-hour format (e.g. 09:30 AM).');
      return;
    }
    if (reminderOption === 'custom' && !reminderCustomTime) {
      setError('Please select a custom reminder time or choose another reminder option.');
      return;
    }
    if (durationInfo && !durationInfo.valid) {
      setError(durationInfo.error);
      return;
    }
    onSave({
      title,
      description,
      status,
      progressPercentage,
      priority,
      dueDate,
      startTime,
      endTime,
      reminderOption,
      reminderCustomTime: reminderOption === 'custom' ? reminderCustomTime : '',
      category,
    });
    onClose();
  };

  const sliderVal = progressPercentage === null ? 0 : progressPercentage;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialTask ? 'Edit Task' : 'New Work Task'}
      size="md"
      footer={
        <>
          <button type="button" onClick={onClose} className="dt-btn-secondary">
            Cancel
          </button>
          <button type="submit" form="task-form" className="dt-btn-primary">
            {initialTask ? 'Save Changes' : 'Add Task'}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setError('');
            }}
            className="dt-input"
            placeholder="e.g. Ship weekly product summary"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Description (optional)
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="dt-input resize-none"
            placeholder="Notes, subtasks, or links..."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Status
            </label>
            <StatusDropdown
              value={status}
              onChange={handleStatusChange}
              isOverdue={isTaskOverdue({ dueDate, status }, todayDateStr)}
              size="md"
              fullWidth
              ariaLabel="Task Status"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Priority
            </label>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="dt-input">
              {TASK_PRIORITIES.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="task-due-date-picker"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Due Date (DD-MM-YYYY)
            </label>
            <CustomDatePicker
              id="task-due-date-picker"
              value={dueDate}
              todayDateStr={todayDateStr}
              minDate={todayDateStr}
              allowClear
              required={false}
              ariaLabel="Due Date"
              onChange={(isoDate) => {
                setDueDate(isoDate);
                setError('');
              }}
              onValidationChange={(state) => setDateValidation(state)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Category
            </label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="dt-input">
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Optional Start Time & End Time (side by side on desktop) */}
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="task-start-time"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Start Time (Optional)
              </label>
              <CustomTimePicker
                id="task-start-time"
                value={startTime}
                ariaLabel="Start Time"
                onChange={(hhmm) => {
                  setStartTime(hhmm);
                  setError('');
                }}
                onValidationChange={(st) => setStartTimeValid(st.valid)}
              />
            </div>
            <div>
              <label
                htmlFor="task-end-time"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                End Time (Optional)
              </label>
              <CustomTimePicker
                id="task-end-time"
                value={endTime}
                ariaLabel="End Time"
                onChange={(hhmm) => {
                  setEndTime(hhmm);
                  setError('');
                }}
                onValidationChange={(st) => setEndTimeValid(st.valid)}
              />
            </div>
          </div>

          {durationInfo && (
            <div
              role={durationInfo.valid ? 'status' : 'alert'}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                durationInfo.valid
                  ? 'bg-[#F5F3FF] dark:bg-[#7C3AED]/15 text-[#6D28D9] dark:text-[#C4B5FD]'
                  : 'bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {durationInfo.valid
                  ? `Scheduled duration: ${durationInfo.long}`
                  : durationInfo.error}
              </span>
            </div>
          )}
        </div>

        {/* Optional Task Reminder */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="task-reminder-option"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Remind me
            </label>
            <select
              id="task-reminder-option"
              value={reminderOption}
              onChange={(e) => {
                setReminderOption(e.target.value);
                setError('');
              }}
              className="dt-input"
            >
              {TASK_REMINDER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </div>
          {reminderOption === 'custom' && (
            <div>
              <label
                htmlFor="task-reminder-custom-time"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Reminder Time
              </label>
              <CustomTimePicker
                id="task-reminder-custom-time"
                value={reminderCustomTime}
                ariaLabel="Task reminder custom time"
                onChange={(hhmm) => {
                  setReminderCustomTime(hhmm);
                  setError('');
                }}
                onValidationChange={(st) => setRemTimeValid(st.valid)}
              />
            </div>
          )}
        </div>
        {reminderOption !== 'none' && !dueDate && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400">
            Choose a Due Date above to schedule this task reminder automatically.
          </p>
        )}

        {/* Interactive Progress Slider */}
        <div className="rounded-xl border border-slate-200/80 dark:border-[#263247] bg-[#F8FAFC] dark:bg-[#111827] p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#111827] dark:text-[#F8FAFC]">Progress</span>
            <span className="tabular-nums font-bold text-[#7C3AED] dark:text-[#C4B5FD]">
              {progressPercentage === null ? 'Not set' : `${progressPercentage}%`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={sliderVal}
            onChange={(e) => handleProgressChange(Number(e.target.value))}
            className="w-full accent-[#7C3AED] cursor-pointer h-1.5"
          />
          <div className="grid grid-cols-5 gap-1.5">
            {QUICK_PERCENTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleProgressChange(p)}
                className={`rounded-lg py-1 text-xs font-semibold tabular-nums transition ${
                  progressPercentage === p
                    ? 'bg-[#7C3AED] text-white'
                    : 'bg-white dark:bg-[#151F32] border border-slate-200 dark:border-[#263247] text-slate-600 dark:text-[#94A3B8] hover:border-[#7C3AED]/50'
                }`}
              >
                {p}%
              </button>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}

export function WorkTrackerPage() {
  const { authUser, tasks, todayDateStr, addTask, updateTask, deleteTask } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectDateBtnRef = useRef(null);

  const [viewMode, setViewMode] = useState('list'); // 'list' | 'board'
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'week' | 'month' | 'date' | 'range'
  const [periodAnchor, setPeriodAnchor] = useState(todayDateStr);
  const [rangeStart, setRangeStart] = useState(todayDateStr);
  const [rangeEnd, setRangeEnd] = useState(addDays(todayDateStr, 6));
  const [calOpen, setCalOpen] = useState(false);

  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [modalState, setModalState] = useState({ open: false, task: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [remoteScopedTasks, setRemoteScopedTasks] = useState(null);

  // Support deep link from Calendar "+ Add Task": /tasks?addDate=YYYY-MM-DD (SPA + direct reload safe)
  const handledAddDateRef = useRef('');
  useEffect(() => {
    const addDate = searchParams.get('addDate');
    if (addDate && /^\d{4}-\d{2}-\d{2}$/.test(addDate) && handledAddDateRef.current !== addDate) {
      handledAddDateRef.current = addDate;
      setDateFilter('date');
      setPeriodAnchor(addDate);
      if (!isPastCalendarDate(addDate, todayDateStr)) {
        setModalState({ open: true, task: null });
      }
      // Clean URL asynchronously after modal mounts so AnimatePresence transitions never cancel it
      setTimeout(() => setSearchParams({}, { replace: true }), 250);
    }
  }, [searchParams, setSearchParams, todayDateStr]);

  const isSelectedDateLocked =
    (dateFilter === 'date' || dateFilter === 'today') &&
    isPastCalendarDate(periodAnchor, todayDateStr);

  // Determine active date range for filtering & MySQL API sync
  const activeBounds = useMemo(() => {
    if (dateFilter === 'today' || dateFilter === 'date') {
      return { mode: 'single', date: periodAnchor, from: periodAnchor, to: periodAnchor };
    }
    if (dateFilter === 'week') {
      const { start, end } = getWeekBoundsMonToSun(periodAnchor);
      return { mode: 'range', from: start, to: end };
    }
    if (dateFilter === 'month') {
      const { start, end } = getMonthBounds(periodAnchor);
      return { mode: 'range', from: start, to: end };
    }
    if (dateFilter === 'range') {
      const start = rangeStart && rangeEnd && rangeStart > rangeEnd ? rangeEnd : rangeStart;
      const end = rangeStart && rangeEnd && rangeStart > rangeEnd ? rangeStart : rangeEnd;
      return { mode: 'range', from: start || '', to: end || '' };
    }
    return { mode: 'all', from: '', to: '' };
  }, [dateFilter, periodAnchor, rangeStart, rangeEnd]);

  // Synchronize filtered task set directly with MySQL via /api/tasks?date=... or ?from=...&to=...
  useEffect(() => {
    let active = true;
    if (!authUser?.uid || activeBounds.mode === 'all') {
      setRemoteScopedTasks(null);
      return undefined;
    }
    const params =
      activeBounds.mode === 'single'
        ? { date: activeBounds.date }
        : { from: activeBounds.from, to: activeBounds.to };

    fetchTasksApi(params)
      .then((rows) => {
        if (active && Array.isArray(rows)) setRemoteScopedTasks(rows);
      })
      .catch(() => {
        if (active) setRemoteScopedTasks(null);
      });

    return () => {
      active = false;
    };
  }, [authUser?.uid, activeBounds.mode, activeBounds.date, activeBounds.from, activeBounds.to, tasks.length]);

  // Merge MySQL-scoped results with live context tasks so optimistic updates & Undo reflect instantaneously
  const dateScopedTasks = useMemo(() => {
    if (activeBounds.mode === 'all') return tasks;
    const liveMap = new Map(tasks.map((t) => [t.id, t]));
    if (remoteScopedTasks) {
      return remoteScopedTasks
        .map((r) => liveMap.get(r.id) || r)
        .filter((t) => {
          if (!t.dueDate) return false;
          if (activeBounds.mode === 'single') return t.dueDate === activeBounds.date;
          if (activeBounds.from && t.dueDate < activeBounds.from) return false;
          if (activeBounds.to && t.dueDate > activeBounds.to) return false;
          return true;
        });
    }
    return tasks.filter((t) => {
      if (!t.dueDate) return false;
      if (activeBounds.mode === 'single') return t.dueDate === activeBounds.date;
      if (activeBounds.from && t.dueDate < activeBounds.from) return false;
      if (activeBounds.to && t.dueDate > activeBounds.to) return false;
      return true;
    });
  }, [tasks, remoteScopedTasks, activeBounds]);

  // Dynamic Productivity Overview (strictly from dateScopedTasks, ZERO double-counting of Overdue!)
  const stats = useMemo(() => {
    const total = dateScopedTasks.length;
    const completed = dateScopedTasks.filter((t) => t.status === 'completed').length;
    const overdue = dateScopedTasks.filter((t) => isTaskOverdue(t, todayDateStr)).length;
    const inProgress = dateScopedTasks.filter(
      (t) => t.status === 'in_progress' && !isTaskOverdue(t, todayDateStr)
    ).length;
    const onHold = dateScopedTasks.filter(
      (t) => t.status === 'on_hold' && !isTaskOverdue(t, todayDateStr)
    ).length;
    const pending = dateScopedTasks.filter(
      (t) => t.status === 'pending' && !isTaskOverdue(t, todayDateStr)
    ).length;

    const completionRate = total === 0 ? 0 : Math.round((completed / total) * 100);
    const totalPctSum = dateScopedTasks.reduce((sum, t) => {
      if (t.progressPercentage !== null && t.progressPercentage !== undefined) {
        return sum + Number(t.progressPercentage);
      }
      if (t.status === 'completed') return sum + 100;
      return sum;
    }, 0);
    const overallProgress = total === 0 ? 0 : Math.round(totalPctSum / total);

    return {
      total,
      completed,
      inProgress,
      pending,
      onHold,
      overdue,
      completionRate,
      overallProgress,
      segments: [
        { key: 'completed', label: 'Completed', count: completed, color: '#10B981' },
        { key: 'in_progress', label: 'In Progress', count: inProgress, color: '#3B82F6' },
        { key: 'on_hold', label: 'On Hold', count: onHold, color: '#A855F7' },
        { key: 'pending', label: 'Pending', count: pending, color: '#F59E0B' },
        { key: 'overdue', label: 'Overdue', count: overdue, color: '#EF4444' },
      ],
    };
  }, [dateScopedTasks, todayDateStr]);

  // Apply status, priority, search, and deterministic sorting (due_date ASC, priority DESC)
  const filteredTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dateScopedTasks
      .filter((t) => {
        if (statusFilter === 'all') return true;
        if (statusFilter === 'overdue') return isTaskOverdue(t, todayDateStr);
        return t.status === statusFilter && !isTaskOverdue(t, todayDateStr);
      })
      .filter((t) => (priorityFilter === 'all' ? true : t.priority === priorityFilter))
      .filter((t) =>
        !q
          ? true
          : t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const dA = a.dueDate || '9999-12-31';
        const dB = b.dueDate || '9999-12-31';
        if (dA !== dB) return dA.localeCompare(dB);
        // Sort within each date by starting time (unscheduled tasks appear last)
        const sA = a.startTime || '99:99';
        const sB = b.startTime || '99:99';
        if (sA !== sB) return sA.localeCompare(sB);
        const pA = PRIORITY_RANK[a.priority] ?? 2;
        const pB = PRIORITY_RANK[b.priority] ?? 2;
        if (pA !== pB) return pA - pB;
        return (a.title || '').localeCompare(b.title || '');
      });
  }, [dateScopedTasks, statusFilter, priorityFilter, query, todayDateStr]);

  // Weekly & monthly grouped lists
  const groupedTasks = useMemo(() => {
    if (dateFilter !== 'week' && dateFilter !== 'month') return null;
    const map = new Map();
    for (const t of filteredTasks) {
      const key = t.dueDate || 'unscheduled';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(t);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredTasks, dateFilter]);

  const historyByDate = useMemo(() => {
    const map = new Map();
    dateScopedTasks
      .filter((t) => t.status === 'completed')
      .forEach((t) => {
        const key = (t.completedAt || t.dueDate || todayDateStr).slice(0, 10);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(t);
      });
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [dateScopedTasks, todayDateStr]);

  const periodLabel = useMemo(() => {
    if (dateFilter === 'today' || dateFilter === 'date') {
      return formatDisplayDate(periodAnchor, { day: 'numeric', month: 'long', year: 'numeric' });
    }
    if (dateFilter === 'week') {
      return formatWeekLabel(activeBounds.from, activeBounds.to);
    }
    if (dateFilter === 'month') {
      return formatDisplayDate(activeBounds.from, { month: 'long', year: 'numeric' });
    }
    return '';
  }, [dateFilter, periodAnchor, activeBounds]);

  const shiftPeriod = (delta) => {
    if (dateFilter === 'today' || dateFilter === 'date') {
      setPeriodAnchor((prev) => addDays(prev, delta));
    } else if (dateFilter === 'week') {
      setPeriodAnchor((prev) => addDays(prev, delta * 7));
    } else if (dateFilter === 'month') {
      setPeriodAnchor((prev) => shiftMonthDate(prev, delta));
    }
  };

  const hasActiveFilters =
    dateFilter !== 'all' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    query.trim().length > 0;

  const clearAllFilters = () => {
    setDateFilter('all');
    setPeriodAnchor(todayDateStr);
    setStatusFilter('all');
    setPriorityFilter('all');
    setQuery('');
    setCalOpen(false);
  };

  const defaultDueDateForAdd =
    dateFilter === 'today' || dateFilter === 'date' ? periodAnchor : todayDateStr;

  const emptyMessage = useMemo(() => {
    if (dateFilter === 'today' && periodAnchor === todayDateStr) {
      return 'No tasks scheduled for today.';
    }
    if (dateFilter === 'week') {
      return 'No tasks scheduled for this week.';
    }
    if (dateFilter === 'month') {
      return `No tasks scheduled for ${periodLabel}.`;
    }
    if (dateFilter === 'date' || dateFilter === 'today') {
      return `No tasks scheduled for ${formatDisplayDate(periodAnchor, { day: 'numeric', month: 'long', year: 'numeric' })}.`;
    }
    if (dateFilter === 'range') {
      return 'No tasks scheduled in this date range.';
    }
    return 'Try adjusting your filters or create a new task to track today’s work.';
  }, [dateFilter, periodAnchor, todayDateStr, periodLabel]);

  const handleStatusChange = (task, nextStatus) => {
    const label = getStatusMeta(nextStatus).label;
    updateTask(
      task.id,
      { status: nextStatus },
      { toastMessage: `Marked as ${label}`, allowUndo: true }
    );
  };

  const handleProgressCommit = (task, pct) => {
    const previewLabel = pct === 0 ? 'Pending' : pct === 100 ? 'Completed' : 'In Progress';
    updateTask(
      task.id,
      { progressPercentage: pct },
      { toastMessage: `Progress set to ${pct}% (${previewLabel})`, allowUndo: true }
    );
  };

  const handleToggleCheckbox = (task) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    handleStatusChange(task, nextStatus);
  };

  const filterButtons = [
    { id: 'all', label: 'All Tasks', icon: ListFilter },
    { id: 'today', label: 'Today', icon: Clock },
    { id: 'week', label: 'This Week', icon: CalendarDays },
    { id: 'month', label: 'This Month', icon: Calendar },
    { id: 'date', label: 'Select Date', icon: CalendarDays },
    { id: 'range', label: 'Custom Date Range', icon: CalendarRange },
  ];

  const metricCards = [
    { label: 'Total', value: stats.total, color: '#64748B', icon: TrendingUp },
    { label: 'Completed', value: stats.completed, color: '#10B981', icon: CheckCircle2 },
    { label: 'In Progress', value: stats.inProgress, color: '#3B82F6', icon: LoaderCircle },
    { label: 'Pending', value: stats.pending, color: '#F59E0B', icon: CircleDashed },
    { label: 'Overdue', value: stats.overdue, color: '#EF4444', icon: AlertCircle },
    { label: 'On Hold', value: stats.onHold, color: '#A855F7', icon: PauseCircle },
  ];

  const renderTaskCard = (task) => {
    const prioMeta = getPriorityMeta(task.priority);
    const overdue = isTaskOverdue(task, todayDateStr);
    const completed = task.status === 'completed';
    const taskLocked = Boolean(task.dueDate && isPastCalendarDate(task.dueDate, todayDateStr));
    const dueBadge = getDueBadge(task, todayDateStr);
    const schedule = formatTaskSchedule(task);

    return (
      <article
        key={task.id}
        className={`dt-card p-4 sm:p-5 border-l-4 transition-all duration-200 hover:shadow-soft-lg ${
          completed
            ? 'border-l-emerald-500 bg-emerald-50/15 dark:bg-emerald-950/10'
            : overdue
            ? 'border-l-red-500'
            : task.status === 'on_hold'
            ? 'border-l-purple-500'
            : task.status === 'in_progress'
            ? 'border-l-blue-500'
            : 'border-l-amber-400'
        }`}
      >
        <div className="flex flex-col xl:flex-row xl:items-center gap-4">
          <div className="flex items-start gap-3.5 flex-1 min-w-0">
            <button
              type="button"
              disabled={taskLocked}
              onClick={() => !taskLocked && handleToggleCheckbox(task)}
              title={
                taskLocked
                  ? LOCKED_DATE_MESSAGE
                  : completed
                  ? 'Reopen task'
                  : 'Mark as completed (100%)'
              }
              aria-label={taskLocked ? 'Locked historical task' : completed ? 'Reopen task' : 'Mark as completed'}
              className={`mt-0.5 shrink-0 transition-transform duration-150 ${
                taskLocked ? 'cursor-not-allowed opacity-70' : 'hover:scale-110'
              }`}
            >
              {completed ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              ) : taskLocked ? (
                <Lock className="w-4 h-4 text-slate-400 dark:text-[#64748B]" />
              ) : (
                <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 hover:text-[#7C3AED]" />
              )}
            </button>

            <div className="min-w-0 flex-1 space-y-1.5">
              <h3
                className={`text-[15px] font-semibold leading-snug transition ${
                  completed
                    ? 'line-through text-slate-400 dark:text-[#64748B]'
                    : 'text-[#111827] dark:text-[#F8FAFC]'
                }`}
              >
                {task.title}
              </h3>
              {task.description && (
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] line-clamp-2 leading-relaxed">
                  {task.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <CategoryBadge category={task.category} size="xs" />
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${prioMeta.badge}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${prioMeta.dot}`} />
                  {prioMeta.label}
                </span>
                {task.dueDate && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                    <Calendar className="w-3 h-3" />
                    {formatShortDate(task.dueDate)}
                  </span>
                )}
                {schedule && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F3FF] dark:bg-[#7C3AED]/15 text-[#6D28D9] dark:text-[#C4B5FD] px-2 py-0.5 text-[11px] font-medium tabular-nums">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>{schedule.range}</span>
                    {schedule.durationShort && (
                      <span className="opacity-80">· Duration: {schedule.durationShort}</span>
                    )}
                  </span>
                )}
                {dueBadge && !dueBadge.plain && (
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] ${dueBadge.tone}`}>
                    {dueBadge.label}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 xl:shrink-0 pl-8 xl:pl-0">
            {taskLocked ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-[#111827] border border-slate-200 dark:border-[#263247] px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-[#64748B]">
                <Lock className="w-3 h-3" />
                Locked · {task.progressPercentage ?? 0}% · {getStatusMeta(task.status).label}
              </span>
            ) : (
              <>
                <TaskProgressControl
                  value={task.progressPercentage}
                  status={task.status}
                  isOverdue={overdue}
                  onCommit={(pct) => handleProgressCommit(task, pct)}
                />

                <StatusDropdown
                  value={task.status}
                  isOverdue={overdue}
                  onChange={(nextStatus) => handleStatusChange(task, nextStatus)}
                  ariaLabel={`Status for ${task.title}`}
                />

                <div className="flex items-center gap-1 ml-auto xl:ml-0">
                  <button
                    type="button"
                    onClick={() => setModalState({ open: true, task })}
                    title="Edit task"
                    aria-label="Edit task"
                    className="p-2 rounded-lg text-slate-400 hover:text-[#7C3AED] hover:bg-[#F5F3FF] dark:hover:bg-[#1E293B] transition"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(task)}
                    title="Delete task"
                    aria-label="Delete task"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#F8FAFC] tracking-tight">
            Work Tracker
          </h1>
          <p className="text-sm text-slate-500 dark:text-[#94A3B8] mt-1">
            Manage task statuses, update individual progress, and monitor overall productivity.
          </p>
        </div>
        <button
          type="button"
          disabled={isSelectedDateLocked}
          title={isSelectedDateLocked ? LOCKED_DATE_MESSAGE : undefined}
          onClick={() => setModalState({ open: true, task: null })}
          className="dt-btn-primary self-start sm:self-auto"
        >
          {isSelectedDateLocked ? <Lock className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {isSelectedDateLocked ? 'Date Locked' : 'Add Task'}
        </button>
      </div>

      {isSelectedDateLocked && <LockedDateBanner />}

      {/* Horizontal Date Filter Navigation Bar */}
      <div className="dt-card p-3 sm:p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterButtons.map((btn) => {
              const Icon = btn.icon;
              const active = dateFilter === btn.id;
              return (
                <button
                  key={btn.id}
                  ref={btn.id === 'date' ? selectDateBtnRef : null}
                  type="button"
                  onClick={() => {
                    if (btn.id === 'today') {
                      setPeriodAnchor(todayDateStr);
                      setDateFilter('today');
                      setCalOpen(false);
                    } else if (btn.id === 'week' || btn.id === 'month') {
                      setPeriodAnchor(todayDateStr);
                      setDateFilter(btn.id);
                      setCalOpen(false);
                    } else if (btn.id === 'date') {
                      setDateFilter('date');
                      setCalOpen((v) => (dateFilter === 'date' ? !v : true));
                    } else {
                      setDateFilter(btn.id);
                      setCalOpen(false);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-150 ${
                    active
                      ? 'bg-[#7C3AED] text-white shadow-sm'
                      : 'bg-[#F8FAFC] dark:bg-[#111827] text-slate-600 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
            >
              <X className="w-3.5 h-3.5" />
              Clear Filters
            </button>
          )}
        </div>

        {/* Period Navigation (Daily / Weekly / Monthly / Select Date) */}
        {(dateFilter === 'today' ||
          dateFilter === 'date' ||
          dateFilter === 'week' ||
          dateFilter === 'month') && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-[#263247]">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Previous period"
                title="Previous period"
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#263247] flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:bg-slate-50 dark:hover:bg-[#1E293B] hover:text-[#111827] dark:hover:text-white transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
                {periodLabel}
              </span>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Next period"
                title="Next period"
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#263247] flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:bg-slate-50 dark:hover:bg-[#1E293B] hover:text-[#111827] dark:hover:text-white transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {dateFilter === 'date' && (
              <button
                type="button"
                onClick={() => setCalOpen(true)}
                className="text-xs font-medium text-[#7C3AED] dark:text-[#C4B5FD] hover:underline"
              >
                Open mini calendar
              </button>
            )}
          </div>
        )}

        {/* Custom Date Range Picker Row */}
        {dateFilter === 'range' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-slate-100 dark:border-[#263247]">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                Start Date (DD-MM-YYYY)
              </label>
              <CustomDatePicker
                value={rangeStart}
                todayDateStr={todayDateStr}
                allowClear={false}
                required
                ariaLabel="Range start date"
                onChange={(iso) => iso && setRangeStart(iso)}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                End Date (DD-MM-YYYY)
              </label>
              <CustomDatePicker
                value={rangeEnd}
                todayDateStr={todayDateStr}
                allowClear={false}
                required
                ariaLabel="Range end date"
                onChange={(iso) => iso && setRangeEnd(iso)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Mini Task Calendar Popover (Select Date) */}
      <TaskDateCalendarPopover
        open={calOpen}
        anchorRef={selectDateBtnRef}
        onClose={() => setCalOpen(false)}
        selectedDate={periodAnchor}
        onSelectDate={(iso) => {
          setPeriodAnchor(iso);
          setDateFilter('date');
        }}
        todayDateStr={todayDateStr}
        tasks={tasks}
      />

      {/* Dynamic Productivity Overview */}
      <section className="dt-card p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center gap-6">
          <div className="flex items-center gap-5 shrink-0">
            <CircularProgressRing percentage={stats.completionRate} />
            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#94A3B8]">
                  Task Completion Rate
                </p>
                <p className="text-xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
                  {stats.completionRate}%
                  <span className="text-xs font-normal text-slate-500 dark:text-[#94A3B8] ml-1.5">
                    ({stats.completed}/{stats.total} completed)
                  </span>
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#94A3B8]">
                  Overall Work Progress
                </p>
                <p className="text-xl font-bold text-[#7C3AED] dark:text-[#C4B5FD] tabular-nums">
                  {stats.overallProgress}%
                  <span className="text-xs font-normal text-slate-500 dark:text-[#94A3B8] ml-1.5">
                    avg across tasks
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="hidden lg:block w-px h-24 bg-slate-100 dark:bg-[#263247]" />

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 flex-1">
            {metricCards.map((m) => {
              const Icon = m.icon;
              const filterKey = m.label === 'Total' ? 'all' : m.label.toLowerCase().replace(' ', '_');
              const isActive = statusFilter === filterKey && filterKey !== 'all';
              return (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => setStatusFilter(filterKey)}
                  className={`rounded-xl border p-3 text-left transition ${
                    isActive
                      ? 'border-[#7C3AED] bg-[#F5F3FF]/60 dark:bg-[#7C3AED]/10'
                      : 'border-slate-200/70 dark:border-[#263247] bg-[#F8FAFC] dark:bg-[#111827] hover:border-[#7C3AED]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] truncate">
                      {m.label}
                    </span>
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: m.color }} />
                  </div>
                  <div className="text-xl font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums">
                    {m.value}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#111827] overflow-hidden gap-[2px]">
            {stats.total > 0 &&
              stats.segments
                .filter((s) => s.count > 0)
                .map((seg) => (
                  <div
                    key={seg.key}
                    title={`${seg.label}: ${seg.count} (${Math.round((seg.count / stats.total) * 100)}%)`}
                    style={{
                      width: `${(seg.count / stats.total) * 100}%`,
                      backgroundColor: seg.color,
                    }}
                    className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
                  />
                ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
            {stats.segments.map((seg) => (
              <span key={seg.key} className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: seg.color }} />
                {seg.label}: {seg.count}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Secondary Filters & View Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter tasks..."
              className="dt-input pl-9 py-2"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="dt-input w-auto py-2"
          >
            <option value="all">All Statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
            <option value="overdue">Overdue</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="dt-input w-auto py-2"
          >
            <option value="all">All Priorities</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </div>

        <div className="inline-flex rounded-xl bg-white dark:bg-[#151F32] border border-slate-200 dark:border-[#263247] p-1 self-start">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              viewMode === 'list' ? 'bg-[#7C3AED] text-white' : 'text-slate-600 dark:text-[#94A3B8]'
            }`}
          >
            <LayoutList className="w-3.5 h-3.5" /> List
          </button>
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              viewMode === 'board' ? 'bg-[#7C3AED] text-white' : 'text-slate-600 dark:text-[#94A3B8]'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" /> Board
          </button>
        </div>
      </div>

      {/* List View (Grouped by day/date for Weekly & Monthly) */}
      {viewMode === 'list' ? (
        filteredTasks.length === 0 ? (
          <div className="dt-card">
            <EmptyState
              icon={CalendarDays}
              title={emptyMessage}
              description={
                dateFilter === 'all'
                  ? 'Add a task to start tracking progress.'
                  : 'Create a task scheduled for this period or switch filters.'
              }
              action={
                isSelectedDateLocked ? undefined : (
                  <button
                    type="button"
                    onClick={() => setModalState({ open: true, task: null })}
                    className="dt-btn-primary"
                  >
                    <Plus className="w-4 h-4" />
                    Add Task
                  </button>
                )
              }
            />
          </div>
        ) : groupedTasks ? (
          <div className="space-y-6">
            {groupedTasks.map(([dateKey, items]) => (
              <div key={dateKey} className="space-y-2.5">
                <div className="flex items-center gap-2 px-1">
                  <Calendar className="w-3.5 h-3.5 text-[#7C3AED]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-[#94A3B8]">
                    {dateKey === 'unscheduled'
                      ? 'Unscheduled'
                      : formatDisplayDate(dateKey, {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                  </h3>
                  <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                    ({items.length})
                  </span>
                </div>
                <div className="space-y-2.5">{items.map(renderTaskCard)}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">{filteredTasks.map(renderTaskCard)}</div>
        )
      ) : (
        /* 4-Column Board View */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {TASK_STATUSES.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            return (
              <div
                key={col.id}
                className="rounded-2xl border border-slate-200/70 dark:border-[#263247] bg-slate-50/80 dark:bg-[#101828]/80 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between px-1">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${col.badge}`}>
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: col.color }} />
                    {col.label}
                  </span>
                  <span className="text-xs font-medium text-slate-400 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-[#263247] p-5 text-center text-xs text-slate-400">
                      No tasks
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const prioMeta = getPriorityMeta(task.priority);
                      const overdue = isTaskOverdue(task, todayDateStr);
                      const completed = task.status === 'completed';
                      const taskLocked = Boolean(
                        task.dueDate && isPastCalendarDate(task.dueDate, todayDateStr)
                      );
                      const dueBadge = getDueBadge(task, todayDateStr);
                      const boardSchedule = formatTaskSchedule(task);
                      return (
                        <div
                          key={task.id}
                          className={`rounded-xl bg-white dark:bg-[#151F32] border border-slate-200/80 dark:border-[#263247] p-3.5 space-y-3 shadow-sm hover:border-[#7C3AED]/40 transition ${
                            completed ? 'border-l-[3px] border-l-emerald-500' : overdue ? 'border-l-[3px] border-l-red-500' : ''
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <button
                              type="button"
                              disabled={taskLocked}
                              onClick={() => !taskLocked && handleToggleCheckbox(task)}
                              className={`mt-0.5 shrink-0 ${taskLocked ? 'cursor-not-allowed opacity-70' : ''}`}
                              aria-label={taskLocked ? 'Locked task' : completed ? 'Reopen task' : 'Complete task'}
                            >
                              {completed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                              ) : taskLocked ? (
                                <Lock className="w-3.5 h-3.5 text-slate-400" />
                              ) : (
                                <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 hover:text-[#7C3AED]" />
                              )}
                            </button>
                            <span
                              className={`text-sm font-semibold leading-snug flex-1 ${
                                completed
                                  ? 'line-through text-slate-400 dark:text-[#64748B]'
                                  : 'text-[#111827] dark:text-[#F8FAFC]'
                              }`}
                            >
                              {task.title}
                            </span>
                            {!taskLocked && (
                              <button
                                type="button"
                                onClick={() => setModalState({ open: true, task })}
                                className="p-1 text-slate-400 hover:text-[#7C3AED] shrink-0"
                                aria-label="Edit task"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {task.description && (
                            <p className="text-xs text-slate-500 dark:text-[#94A3B8] line-clamp-2">
                              {task.description}
                            </p>
                          )}

                          {boardSchedule && (
                            <div className="inline-flex items-center gap-1 rounded-lg bg-[#F5F3FF] dark:bg-[#7C3AED]/15 text-[#6D28D9] dark:text-[#C4B5FD] px-2 py-1 text-[10px] font-medium tabular-nums">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {boardSchedule.range}
                                {boardSchedule.durationShort ? ` · ${boardSchedule.durationShort}` : ''}
                              </span>
                            </div>
                          )}

                          {!taskLocked && (
                            <TaskProgressControl
                              value={task.progressPercentage}
                              status={task.status}
                              isOverdue={overdue}
                              compact
                              onCommit={(pct) => handleProgressCommit(task, pct)}
                            />
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${prioMeta.badge}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${prioMeta.dot}`} />
                              {prioMeta.label}
                            </span>
                            {dueBadge && (
                              <span className={`text-[10px] rounded-full px-2 py-0.5 ${dueBadge.tone}`}>
                                {dueBadge.label}
                              </span>
                            )}
                          </div>

                          <div className="pt-2 border-t border-slate-100 dark:border-[#263247]">
                            {taskLocked ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#64748B]">
                                <Lock className="w-3 h-3" />
                                Locked · {task.progressPercentage ?? 0}% · {getStatusMeta(task.status).label}
                              </span>
                            ) : (
                              <StatusDropdown
                                value={task.status}
                                isOverdue={overdue}
                                onChange={(nextStatus) => handleStatusChange(task, nextStatus)}
                                fullWidth
                                ariaLabel={`Status for ${task.title}`}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Daily Work History */}
      <section className="dt-card p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <History className="w-5 h-5 text-[#7C3AED] dark:text-[#A78BFA]" />
          <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
            Daily Work History
          </h2>
        </div>
        {historyByDate.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-[#94A3B8]">
            Completed tasks in this view will appear here grouped by completion date.
          </p>
        ) : (
          <div className="space-y-4">
            {historyByDate.map(([dateStr, items]) => (
              <div key={dateStr} className="space-y-2">
                <div className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD] tabular-nums">
                  {formatShortDate(dateStr)} · {items.length} completed
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {items.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span className="truncate">{t.title}</span>
                      </span>
                      {!isPastCalendarDate(t.dueDate, todayDateStr) && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(t, 'pending')}
                          className="text-[11px] font-medium text-slate-500 hover:text-[#7C3AED] dark:hover:text-[#C4B5FD] shrink-0"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {modalState.open && (
        <TaskFormModal
          open={modalState.open}
          onClose={() => setModalState({ open: false, task: null })}
          initialTask={modalState.task}
          defaultDate={defaultDueDateForAdd}
          todayDateStr={todayDateStr}
          onSave={(data) => {
            if (modalState.task) {
              updateTask(modalState.task.id, data, {
                toastMessage: 'Task updated.',
                allowUndo: true,
              });
            } else {
              addTask(data);
            }
          }}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete task?"
        message={`"${deleteTarget?.title}" will be removed from your Work Tracker.`}
        confirmLabel="Delete Task"
        onConfirm={() => deleteTask(deleteTarget.id)}
      />
    </div>
  );
}
