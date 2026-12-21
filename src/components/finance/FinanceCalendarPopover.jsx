import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import {
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  isoToDisplayDMY,
  parseDateStr,
  toDateStr,
} from '../../lib/dateUtils';
import { MonthDropdown, YearDropdown } from '../calendar/CalendarSelectors';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function FinanceCalendarPopover({
  open,
  anchorRef,
  onClose,
  selectedDate,
  onSelectDate,
  todayDateStr,
}) {
  const popRef = useRef(null);
  const initial = parseDateStr(selectedDate) || parseDateStr(todayDateStr);
  const [view, setView] = useState({
    year: initial ? initial.year : 2026,
    month: initial ? initial.month : 12,
  });
  const [pos, setPos] = useState({ top: 0, left: 0, width: 344, placement: 'bottom' });

  useEffect(() => {
    if (!open) return;
    const p = parseDateStr(selectedDate) || parseDateStr(todayDateStr);
    if (p) setView({ year: p.year, month: p.month });
  }, [open, selectedDate, todayDateStr]);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef?.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(344, window.innerWidth - 24);
    const estHeight = 390;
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
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (e) => {
      if (popRef.current?.contains(e.target) || anchorRef?.current?.contains(e.target)) return;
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

  const cells = useMemo(() => {
    const daysInCurrent = getDaysInMonth(view.year, view.month);
    const firstWeekday = getFirstWeekdayOfMonth(view.year, view.month);
    const prevDt = new Date(Date.UTC(view.year, view.month - 2, 15));
    const prevY = prevDt.getUTCFullYear();
    const prevM = prevDt.getUTCMonth() + 1;
    const daysInPrev = getDaysInMonth(prevY, prevM);
    const nextDt = new Date(Date.UTC(view.year, view.month, 15));
    const nextY = nextDt.getUTCFullYear();
    const nextM = nextDt.getUTCMonth() + 1;

    const list = [];
    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
      const d = daysInPrev - i;
      list.push({ iso: toDateStr(prevY, prevM, d), day: d, currentMonth: false });
    }
    for (let d = 1; d <= daysInCurrent; d += 1) {
      list.push({ iso: toDateStr(view.year, view.month, d), day: d, currentMonth: true });
    }
    let nd = 1;
    while (list.length < 42) {
      list.push({ iso: toDateStr(nextY, nextM, nd), day: nd, currentMonth: false });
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

  const popover = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popRef}
          role="dialog"
          aria-label="Select finance date"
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
          className="rounded-2xl bg-white dark:bg-[#151F32] border border-slate-200 dark:border-[#263247] shadow-popover p-4 space-y-3 select-none"
        >
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              aria-label="Previous month"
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
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400">
            {WEEKDAYS.map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map(({ iso, day, currentMonth }) => {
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
                  title={isPast ? `${isoToDisplayDMY(iso)} (Locked — view only)` : isoToDisplayDMY(iso)}
                  className={`relative h-9 rounded-lg text-xs tabular-nums flex items-center justify-center transition ${
                    isSelected
                      ? 'bg-[#7C3AED] text-white font-semibold'
                      : isToday
                      ? 'ring-[1.5px] ring-inset ring-[#7C3AED] text-[#7C3AED] dark:text-[#C4B5FD] font-semibold'
                      : !currentMonth
                      ? 'text-slate-300 dark:text-[#475569]'
                      : isPast
                      ? 'text-slate-400 dark:text-[#64748B] hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                      : 'text-[#111827] dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                  }`}
                >
                  {day}
                  {isPast && !isSelected && (
                    <Lock className="w-2 h-2 absolute bottom-0.5 right-0.5 opacity-45" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-[#263247]">
            <button
              type="button"
              onClick={() => {
                onSelectDate?.(todayDateStr);
                onClose?.();
              }}
              className="rounded-lg bg-[#F5F3FF] dark:bg-[#7C3AED]/15 text-[#6D28D9] dark:text-[#C4B5FD] text-xs font-semibold px-3 py-1.5"
            >
              Today
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-slate-500 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white"
            >
              Close
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(popover, document.body) : null;
}
