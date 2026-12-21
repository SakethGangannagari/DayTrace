import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, CalendarDays, Lock } from 'lucide-react';
import {
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  isoToDisplayDMY,
  normalizePastedDateToDMY,
  parseDateStr,
  toDateStr,
  validateDisplayDMY,
} from '../../lib/dateUtils';
import { isTaskOverdue } from '../../lib/constants';
import { MonthDropdown, YearDropdown } from '../calendar/CalendarSelectors';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function getStatusDotsForDate(dayTasks, todayDateStr) {
  if (!dayTasks || dayTasks.length === 0) return [];
  const allDone = dayTasks.every((t) => t.status === 'completed');
  if (allDone) return ['#10B981']; // All completed -> single crisp green dot

  const colors = [];
  if (dayTasks.some((t) => isTaskOverdue(t, todayDateStr))) colors.push('#EF4444');
  if (dayTasks.some((t) => t.status === 'in_progress' && !isTaskOverdue(t, todayDateStr))) colors.push('#3B82F6');
  if (dayTasks.some((t) => t.status === 'on_hold' && !isTaskOverdue(t, todayDateStr))) colors.push('#A855F7');
  if (dayTasks.some((t) => t.status === 'pending' && !isTaskOverdue(t, todayDateStr))) colors.push('#F59E0B');
  if (dayTasks.some((t) => t.status === 'completed')) colors.push('#10B981');
  return colors.slice(0, 4);
}

export function TaskDateCalendarPopover({
  open,
  anchorRef,
  onClose,
  selectedDate,
  onSelectDate,
  todayDateStr,
  tasks = [],
}) {
  const popRef = useRef(null);
  const initialParsed = parseDateStr(selectedDate) || parseDateStr(todayDateStr);
  const [view, setView] = useState({
    year: initialParsed ? initialParsed.year : 2026,
    month: initialParsed ? initialParsed.month : 12,
  });
  const [manualText, setManualText] = useState(() => isoToDisplayDMY(selectedDate));
  const [manualError, setManualError] = useState('');
  const [pos, setPos] = useState({ top: 0, left: 0, width: 348, placement: 'bottom' });

  useEffect(() => {
    if (!open) return;
    const p = parseDateStr(selectedDate) || parseDateStr(todayDateStr);
    if (p) setView({ year: p.year, month: p.month });
    setManualText(isoToDisplayDMY(selectedDate));
    setManualError('');
  }, [open, selectedDate, todayDateStr]);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef?.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(352, window.innerWidth - 24);
    const estHeight = 468;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const openAbove = spaceBelow < estHeight && rect.top > estHeight;

    let left = rect.left;
    if (left + width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - width - 12);
    }
    if (left < 12) left = 12;

    const top = openAbove
      ? Math.max(12, rect.top - estHeight - 8)
      : Math.min(Math.max(12, window.innerHeight - estHeight - 12), rect.bottom + 8);

    setPos({ top, left, width, placement: openAbove ? 'top' : 'bottom' });
  }, [anchorRef]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    updatePosition();
    const sync = () => updatePosition();
    window.addEventListener('resize', sync);
    window.addEventListener('scroll', sync, true);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('scroll', sync, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (e) => {
      if (
        popRef.current?.contains(e.target) ||
        anchorRef?.current?.contains(e.target)
      ) {
        return;
      }
      // Keep open if user interacts with portaled/nested Year/Month dropdown inside popRef
      onClose?.();
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, anchorRef]);

  const tasksByDate = useMemo(() => {
    const map = new Map();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      if (!map.has(t.dueDate)) map.set(t.dueDate, []);
      map.get(t.dueDate).push(t);
    }
    return map;
  }, [tasks]);

  const cells = useMemo(() => {
    const daysInCurrent = getDaysInMonth(view.year, view.month);
    const firstWeekday = getFirstWeekdayOfMonth(view.year, view.month);

    const prevDt = new Date(Date.UTC(view.year, view.month - 2, 15));
    const prevYear = prevDt.getUTCFullYear();
    const prevMonth = prevDt.getUTCMonth() + 1;
    const daysInPrev = getDaysInMonth(prevYear, prevMonth);

    const nextDt = new Date(Date.UTC(view.year, view.month, 15));
    const nextYear = nextDt.getUTCFullYear();
    const nextMonth = nextDt.getUTCMonth() + 1;

    const list = [];
    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
      const d = daysInPrev - i;
      list.push({ iso: toDateStr(prevYear, prevMonth, d), day: d, currentMonth: false });
    }
    for (let d = 1; d <= daysInCurrent; d += 1) {
      list.push({ iso: toDateStr(view.year, view.month, d), day: d, currentMonth: true });
    }
    let nd = 1;
    while (list.length < 42) {
      list.push({ iso: toDateStr(nextYear, nextMonth, nd), day: nd, currentMonth: false });
      nd += 1;
    }
    return list;
  }, [view]);

  const shiftMonth = (delta) => {
    setView((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 15));
      return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
    });
  };

  const handleManualCommit = (raw) => {
    const res = validateDisplayDMY(raw);
    if (!raw.trim()) {
      setManualError('Enter a date in DD-MM-YYYY format.');
      return;
    }
    if (!res.valid) {
      setManualError(res.error);
      return;
    }
    setManualError('');
    setManualText(res.formatted);
    onSelectDate?.(res.iso);
    onClose?.();
  };

  const handleManualChange = (e) => {
    const raw = e.target.value;
    if (raw.length < manualText.length) {
      setManualText(raw.replace(/[^0-9-]/g, '').slice(0, 10));
      if (manualError) setManualError('');
      return;
    }
    const cleaned = raw.replace(/[^0-9-]/g, '');
    const added = cleaned.slice(manualText.length);
    let next;
    if (added.includes('-') || /^\d-/.test(cleaned) || /^\d{1,2}-\d-/.test(cleaned)) {
      next = cleaned.slice(0, 10);
    } else {
      const digits = cleaned.replace(/-/g, '').slice(0, 8);
      next =
        digits.length <= 2
          ? digits
          : digits.length <= 4
          ? `${digits.slice(0, 2)}-${digits.slice(2)}`
          : `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
    }
    setManualText(next);
    if (manualError) setManualError('');

    if (/^\d{2}-\d{2}-\d{4}$/.test(next)) {
      const res = validateDisplayDMY(next);
      if (res.valid) {
        const p = parseDateStr(res.iso);
        if (p) setView({ year: p.year, month: p.month });
      } else {
        setManualError(res.error);
      }
    }
  };

  const popover = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popRef}
          role="dialog"
          aria-label="Select task date"
          initial={{ opacity: 0, y: pos.placement === 'top' ? 6 : -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: pos.placement === 'top' ? 4 : -4, scale: 0.98 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            top: `${pos.top}px`,
            left: `${pos.left}px`,
            width: `${pos.width}px`,
            zIndex: 80,
          }}
          className="rounded-2xl bg-white dark:bg-[#151F32] border border-slate-200 dark:border-[#263247] shadow-popover p-4 space-y-3.5 select-none"
        >
          {/* Manual DD-MM-YYYY Entry */}
          <div>
            <div className="relative">
              <CalendarDays className="w-4 h-4 text-[#7C3AED] dark:text-[#A78BFA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                inputMode="numeric"
                value={manualText}
                onChange={handleManualChange}
                onPaste={(e) => {
                  const p = e.clipboardData?.getData('text') || '';
                  if (!p) return;
                  e.preventDefault();
                  const norm = normalizePastedDateToDMY(p);
                  setManualText(norm);
                  const res = validateDisplayDMY(norm);
                  if (res.valid && res.iso) {
                    const parsed = parseDateStr(res.iso);
                    if (parsed) setView({ year: parsed.year, month: parsed.month });
                    setManualError('');
                  } else {
                    setManualError(res.error);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleManualCommit(manualText);
                  }
                }}
                placeholder="DD-MM-YYYY"
                aria-label="Manual date entry"
                className="w-full rounded-xl border border-slate-200 dark:border-[#263247] bg-[#F8FAFC] dark:bg-[#111827] pl-9 pr-14 py-2 text-xs font-medium text-[#111827] dark:text-[#F8FAFC] tabular-nums focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20"
              />
              <button
                type="button"
                onClick={() => handleManualCommit(manualText)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-[10px] font-semibold px-2.5 py-1 transition"
              >
                Go
              </button>
            </div>
            {manualError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">{manualError}</p>
            )}
          </div>

          {/* Month & Searchable Year Dropdowns + Prev/Next */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B] transition shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 flex-1 justify-center scale-[0.9] origin-center">
              <MonthDropdown
                value={view.month}
                onChange={(m) => setView((prev) => ({ ...prev, month: m }))}
              />
              <YearDropdown
                value={view.year}
                onChange={(y) => setView((prev) => ({ ...prev, year: y }))}
              />
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B] transition shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400 dark:text-[#64748B]">
            {WEEKDAYS.map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          {/* 6x7 Grid with task counts & multi-status dots */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map(({ iso, day, currentMonth }) => {
              const dayTasks = tasksByDate.get(iso) || [];
              const dots = getStatusDotsForDate(dayTasks, todayDateStr);
              const isSelected = iso === selectedDate;
              const isToday = iso === todayDateStr;
              const isPast = iso < todayDateStr;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    onSelectDate?.(iso);
                    onClose?.();
                  }}
                  title={
                    dayTasks.length > 0
                      ? `${isoToDisplayDMY(iso)}${isPast ? ' (Locked)' : ''}: ${dayTasks.length} ${dayTasks.length === 1 ? 'task' : 'tasks'}`
                      : `${isoToDisplayDMY(iso)}${isPast ? ' (Locked — read only)' : ''}`
                  }
                  className={`relative h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs tabular-nums transition ${
                    isSelected
                      ? isPast
                        ? 'bg-slate-600 text-white font-semibold shadow-sm'
                        : 'bg-[#7C3AED] text-white font-semibold shadow-sm'
                      : isToday
                      ? 'ring-[1.5px] ring-inset ring-[#7C3AED] text-[#7C3AED] dark:text-[#C4B5FD] font-semibold hover:bg-[#F5F3FF] dark:hover:bg-[#7C3AED]/15'
                      : !currentMonth
                      ? 'text-slate-300 dark:text-[#475569] hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                      : isPast
                      ? 'text-slate-400 dark:text-[#64748B] bg-slate-50/70 dark:bg-[#0F172A]/40 hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                      : 'text-[#111827] dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <span className="leading-none">{day}</span>
                  {isPast && !isSelected && (
                    <Lock className="w-2.5 h-2.5 absolute top-1 left-1 text-slate-300 dark:text-[#475569]" />
                  )}
                  {dayTasks.length > 0 && (
                    <span
                      className={`absolute top-0.5 right-1 text-[9px] font-bold leading-none ${
                        isSelected ? 'text-white/90' : 'text-slate-400 dark:text-[#94A3B8]'
                      }`}
                    >
                      {dayTasks.length}
                    </span>
                  )}
                  <div className="flex items-center gap-[2px] h-1.5">
                    {dots.map((color, idx) => (
                      <span
                        key={idx}
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: isSelected ? '#FFFFFF' : color }}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Footer: Today + Legend */}
          <div className="pt-3 border-t border-slate-100 dark:border-[#263247] space-y-2.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  onSelectDate?.(todayDateStr);
                  onClose?.();
                }}
                className="rounded-lg bg-[#F5F3FF] dark:bg-[#7C3AED]/15 hover:bg-[#EDE9FE] dark:hover:bg-[#7C3AED]/25 text-[#6D28D9] dark:text-[#C4B5FD] text-xs font-semibold px-3 py-1.5 transition"
              >
                Today
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-xs text-slate-500 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white px-2 py-1"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-slate-500 dark:text-[#94A3B8]">
              {[
                ['#10B981', 'Done'],
                ['#3B82F6', 'In Prog'],
                ['#F59E0B', 'Pending'],
                ['#EF4444', 'Overdue'],
                ['#A855F7', 'Hold'],
              ].map(([c, label]) => (
                <span key={label} className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c }} />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(popover, document.body) : null;
}
