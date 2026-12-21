import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, ChevronLeft, ChevronRight, Lock, X } from 'lucide-react';
import {
  LOCKED_DATE_MESSAGE,
  addDays,
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  isoToDisplayDMY,
  normalizePastedDateToDMY,
  parseDateStr,
  toDateStr,
  validateDisplayDMY,
} from '../../lib/dateUtils';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const YEAR_MIN = 1950;
const YEAR_MAX = 2100;
const YEAR_OPTIONS = Array.from({ length: YEAR_MAX - YEAR_MIN + 1 }, (_, i) => YEAR_MIN + i);

function formatTypedDate(rawInput, prevText) {
  // Never interfere when user deletes/backspaces
  if (rawInput.length < prevText.length) {
    return rawInput.replace(/[^0-9-]/g, '').slice(0, 10);
  }
  const cleaned = rawInput.replace(/[^0-9-]/g, '');

  // Preserve manual loose D-M-YYYY typing (e.g., "2-" or "2-12-2026" or "02-1-2026")
  const addedChar = cleaned.slice(prevText.length);
  const userTypedHyphen = addedChar.includes('-');
  const hasSingleDigitSegment = /^\d-/.test(cleaned) || /^\d{1,2}-\d-/.test(cleaned);
  if (userTypedHyphen || hasSingleDigitSegment) {
    return cleaned.slice(0, 10);
  }

  // Otherwise auto-format continuous digits: 20122026 -> 20-12-2026
  const digits = cleaned.replace(/-/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
}

export function CustomDatePicker({
  value = '',
  onChange,
  onValidationChange,
  todayDateStr,
  minDate = '',
  disabled = false,
  allowClear = false,
  required = false,
  placeholder = 'DD-MM-YYYY',
  id,
  ariaLabel = 'Date picker',
  className = '',
}) {
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const popupRef = useRef(null);
  const isFocusedRef = useRef(false);
  const lastSyncedValueRef = useRef(value);

  // Store callbacks in refs so inline arrows in parent components NEVER retrigger effects
  const onChangeRef = useRef(onChange);
  const onValidationChangeRef = useRef(onValidationChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    onValidationChangeRef.current = onValidationChange;
  }, [onValidationChange]);

  const fallbackToday =
    todayDateStr ||
    toDateStr(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate());
  const yesterdayIso = useMemo(() => addDays(fallbackToday, -1), [fallbackToday]);

  const [text, setText] = useState(() => isoToDisplayDMY(value));
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [popupPos, setPopupPos] = useState({ top: 0, left: 0, width: 320, placement: 'bottom' });

  const initialParsed = parseDateStr(value) || parseDateStr(fallbackToday);
  const [view, setView] = useState({
    year: initialParsed ? initialParsed.year : 2026,
    month: initialParsed ? initialParsed.month : 12,
  });
  const [activeDayIso, setActiveDayIso] = useState(value || fallbackToday);

  const emitValidation = useCallback((valid, errText, raw) => {
    setError(errText);
    onValidationChangeRef.current?.({ valid, error: errText, raw });
  }, []);

  // Sync ONLY when the external `value` prop genuinely changes (never on unrelated re-renders!)
  useEffect(() => {
    if (lastSyncedValueRef.current === value) return;
    lastSyncedValueRef.current = value;
    if (isFocusedRef.current) return;

    const display = isoToDisplayDMY(value);
    setText(display);
    setError('');
    if (value) {
      const p = parseDateStr(value);
      if (p) {
        setView({ year: p.year, month: p.month });
        setActiveDayIso(p.dateStr);
      }
      onValidationChangeRef.current?.({ valid: true, error: '', raw: display });
    } else if (!required) {
      onValidationChangeRef.current?.({ valid: true, error: '', raw: '' });
    }
  }, [value, required]);

  // Smart portal positioning (~320px compact popover, zero clipping inside modals or viewport edges)
  const updatePosition = useCallback(() => {
    const anchor = containerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const popupWidth = Math.min(320, window.innerWidth - 24);
    const estimatedHeight = 388;
    const errorOffset = error ? 24 : 0;
    const spaceBelow = window.innerHeight - (rect.bottom + errorOffset) - 12;
    const spaceAbove = rect.top - 12;
    const openAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    let left = rect.left;
    if (left + popupWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - popupWidth - 12);
    }
    if (left < 12) left = 12;

    const top = openAbove
      ? Math.max(12, rect.top - estimatedHeight - 8)
      : Math.min(
          Math.max(12, window.innerHeight - estimatedHeight - 12),
          rect.bottom + errorOffset + 8
        );

    setPopupPos({
      top,
      left,
      width: popupWidth,
      placement: openAbove ? 'top' : 'bottom',
    });
  }, [error]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    updatePosition();
    const onResizeOrScroll = () => updatePosition();
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [open, updatePosition]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (e) => {
      if (
        containerRef.current?.contains(e.target) ||
        popupRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        inputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const openCalendar = () => {
    const validCurrent = validateDisplayDMY(text);
    const focusDate = (validCurrent.valid && validCurrent.iso) || value || fallbackToday;
    const p = parseDateStr(focusDate);
    if (p) {
      setView({ year: p.year, month: p.month });
      setActiveDayIso(p.dateStr);
    }
    setOpen(true);
  };

  const syncValidIso = (iso, formatted) => {
    lastSyncedValueRef.current = iso;
    setText(formatted);
    emitValidation(true, '', formatted);
    const p = parseDateStr(iso);
    if (p) {
      setView({ year: p.year, month: p.month });
      setActiveDayIso(p.dateStr);
    }
    onChangeRef.current?.(iso);
  };

  const validateAgainstMinDate = useCallback(
    (iso) => {
      if (minDate && iso && iso < minDate) {
        return { valid: false, error: LOCKED_DATE_MESSAGE };
      }
      return { valid: true, error: '' };
    },
    [minDate]
  );

  const commitTextValidation = (rawText) => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      if (required) {
        emitValidation(false, 'Date is required (DD-MM-YYYY).', rawText);
      } else {
        lastSyncedValueRef.current = '';
        emitValidation(true, '', '');
        onChangeRef.current?.('');
      }
      return;
    }

    const res = validateDisplayDMY(trimmed);
    if (res.valid) {
      const minCheck = validateAgainstMinDate(res.iso);
      if (!minCheck.valid) {
        emitValidation(false, minCheck.error, rawText);
        return;
      }
      syncValidIso(res.iso, res.formatted);
    } else {
      emitValidation(false, res.error, rawText);
    }
  };

  const handleInputChange = (e) => {
    const raw = e.target.value;
    const next = formatTypedDate(raw, text);
    setText(next);

    if (next.length === 0) {
      if (required) {
        emitValidation(false, 'Date is required (DD-MM-YYYY).', '');
      } else {
        lastSyncedValueRef.current = '';
        emitValidation(true, '', '');
        onChangeRef.current?.('');
      }
      return;
    }

    // Validate & sync live when strict 10-char DD-MM-YYYY is completed
    if (/^\d{2}-\d{2}-\d{4}$/.test(next)) {
      const res = validateDisplayDMY(next);
      if (res.valid) {
        const minCheck = validateAgainstMinDate(res.iso);
        if (!minCheck.valid) {
          emitValidation(false, minCheck.error, next);
          return;
        }
        lastSyncedValueRef.current = res.iso;
        emitValidation(true, '', next);
        const p = parseDateStr(res.iso);
        if (p) {
          setView({ year: p.year, month: p.month });
          setActiveDayIso(p.dateStr);
        }
        onChangeRef.current?.(res.iso);
      } else {
        emitValidation(false, res.error, next);
      }
    } else {
      // Keep error clean while typing incomplete segments, but mark invalid for form submit / autosave
      if (error) setError('');
      onValidationChangeRef.current?.({ valid: false, error: '', raw: next });
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData?.getData('text') || '';
    if (!pasted) return;
    e.preventDefault();
    const formatted = normalizePastedDateToDMY(pasted);
    setText(formatted);
    const res = validateDisplayDMY(formatted);
    if (res.valid && res.iso) {
      const minCheck = validateAgainstMinDate(res.iso);
      if (!minCheck.valid) {
        emitValidation(false, minCheck.error, formatted);
        return;
      }
      syncValidIso(res.iso, res.formatted);
    } else if (/^\d{2}-\d{2}-\d{4}$/.test(formatted)) {
      emitValidation(false, res.error, formatted);
    } else {
      onValidationChangeRef.current?.({ valid: false, error: '', raw: formatted });
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitTextValidation(text);
      setOpen(false);
    } else if (e.key === 'ArrowDown' && !open) {
      e.preventDefault();
      openCalendar();
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const handleSelectDate = (isoDate) => {
    if (minDate && isoDate < minDate) {
      emitValidation(false, LOCKED_DATE_MESSAGE, isoToDisplayDMY(isoDate));
      return;
    }
    const display = isoToDisplayDMY(isoDate);
    syncValidIso(isoDate, display);
    setOpen(false);
    inputRef.current?.focus();
  };

  const handleClear = () => {
    lastSyncedValueRef.current = '';
    setText('');
    emitValidation(!required, required ? 'Date is required (DD-MM-YYYY).' : '', '');
    onChangeRef.current?.('');
    setOpen(false);
    inputRef.current?.focus();
  };

  const shiftMonth = (delta) => {
    setView((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 15));
      return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
    });
  };

  // Balanced 6x7 grid with adjacent-month dates shown in muted tone
  const calendarCells = useMemo(() => {
    const daysInCurrent = getDaysInMonth(view.year, view.month);
    const firstWeekday = getFirstWeekdayOfMonth(view.year, view.month);

    const prevDt = new Date(Date.UTC(view.year, view.month - 2, 15));
    const prevYear = prevDt.getUTCFullYear();
    const prevMonth = prevDt.getUTCMonth() + 1;
    const daysInPrev = getDaysInMonth(prevYear, prevMonth);

    const nextDt = new Date(Date.UTC(view.year, view.month, 15));
    const nextYear = nextDt.getUTCFullYear();
    const nextMonth = nextDt.getUTCMonth() + 1;

    const cells = [];

    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
      const d = daysInPrev - i;
      cells.push({ iso: toDateStr(prevYear, prevMonth, d), day: d, currentMonth: false });
    }
    for (let d = 1; d <= daysInCurrent; d += 1) {
      cells.push({ iso: toDateStr(view.year, view.month, d), day: d, currentMonth: true });
    }
    let nextDay = 1;
    while (cells.length < 42) {
      cells.push({ iso: toDateStr(nextYear, nextMonth, nextDay), day: nextDay, currentMonth: false });
      nextDay += 1;
    }

    return cells;
  }, [view]);

  const handleGridKeyDown = (e) => {
    const moveMap = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (moveMap[e.key] !== undefined) {
      e.preventDefault();
      const nextIso = addDays(activeDayIso || fallbackToday, moveMap[e.key]);
      const p = parseDateStr(nextIso);
      if (p) {
        setActiveDayIso(p.dateStr);
        setView({ year: p.year, month: p.month });
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (activeDayIso) handleSelectDate(activeDayIso);
    }
  };

  const popupContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popupRef}
          role="dialog"
          aria-label="Choose date"
          initial={{ opacity: 0, y: popupPos.placement === 'top' ? 6 : -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: popupPos.placement === 'top' ? 4 : -4, scale: 0.97 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            top: `${popupPos.top}px`,
            left: `${popupPos.left}px`,
            width: `${popupPos.width}px`,
            zIndex: 80,
          }}
          className="rounded-2xl bg-white dark:bg-[#151F32] border border-slate-200/90 dark:border-[#263247] shadow-popover p-4 select-none"
        >
          {/* Header: Prev / Month & Year dropdowns / Next */}
          <div className="flex items-center justify-between gap-2 mb-4">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              title="Previous month"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B] hover:text-[#111827] dark:hover:text-[#F8FAFC] transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 flex-1 justify-center">
              <select
                value={view.month}
                onChange={(e) => setView((prev) => ({ ...prev, month: Number(e.target.value) }))}
                aria-label="Select month"
                className="rounded-lg border border-slate-200 dark:border-[#263247] bg-[#F8FAFC] dark:bg-[#111827] px-2.5 py-1.5 text-xs font-semibold text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30 cursor-pointer transition"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1}>{name}</option>
                ))}
              </select>

              <select
                value={view.year}
                onChange={(e) => setView((prev) => ({ ...prev, year: Number(e.target.value) }))}
                aria-label="Select year"
                className="rounded-lg border border-slate-200 dark:border-[#263247] bg-[#F8FAFC] dark:bg-[#111827] px-2 py-1.5 text-xs font-semibold text-[#111827] dark:text-[#F8FAFC] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30 cursor-pointer transition"
              >
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              title="Next month"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B] hover:text-[#111827] dark:hover:text-[#F8FAFC] transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400 dark:text-[#64748B] mb-2">
            {WEEKDAYS.map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          {/* 6x7 Day Grid with muted adjacent months */}
          <div
            role="grid"
            tabIndex={0}
            onKeyDown={handleGridKeyDown}
            className="grid grid-cols-7 gap-1 focus:outline-none"
          >
            {calendarCells.map(({ iso, day, currentMonth }) => {
              const isSelected = iso === value;
              const isToday = iso === fallbackToday;
              const isLocked = Boolean(minDate && iso < minDate);
              const isActive = iso === activeDayIso && !isSelected && !isToday && !isLocked;

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleSelectDate(iso)}
                  title={isLocked ? LOCKED_DATE_MESSAGE : isoToDisplayDMY(iso)}
                  aria-label={isoToDisplayDMY(iso)}
                  aria-pressed={isSelected}
                  className={`relative h-9 rounded-lg text-[13px] tabular-nums transition-all duration-150 flex items-center justify-center ${
                    isLocked
                      ? 'text-slate-300 dark:text-[#3B475C] bg-slate-50/70 dark:bg-[#0F172A]/60 cursor-not-allowed'
                      : isSelected
                      ? 'bg-[#7C3AED] hover:bg-[#8B5CF6] text-white font-semibold shadow-sm'
                      : isToday
                      ? 'ring-[1.5px] ring-inset ring-[#7C3AED] text-[#7C3AED] dark:text-[#C4B5FD] font-semibold hover:bg-[#F5F3FF] dark:hover:bg-[#7C3AED]/15'
                      : !currentMonth
                      ? 'text-slate-300 dark:text-[#475569] hover:bg-slate-100 dark:hover:bg-[#1E293B] hover:text-slate-600 dark:hover:text-[#94A3B8]'
                      : isActive
                      ? 'bg-slate-100 dark:bg-[#1E293B] text-[#111827] dark:text-[#F8FAFC] font-medium'
                      : 'text-[#111827] dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <span>{day}</span>
                  {isLocked && (
                    <Lock className="w-2.5 h-2.5 absolute bottom-0.5 right-0.5 opacity-60" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Footer: Quick selection (Today / Yesterday / Clear) */}
          <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-[#263247]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSelectDate(fallbackToday)}
                className="rounded-lg bg-[#F5F3FF] dark:bg-[#7C3AED]/15 hover:bg-[#EDE9FE] dark:hover:bg-[#7C3AED]/25 text-[#6D28D9] dark:text-[#C4B5FD] text-xs font-semibold px-2.5 py-1.5 transition"
              >
                Today
              </button>
              {(!minDate || yesterdayIso >= minDate) && (
                <button
                  type="button"
                  onClick={() => handleSelectDate(yesterdayIso)}
                  className="rounded-lg bg-slate-100 dark:bg-[#111827] hover:bg-slate-200/70 dark:hover:bg-[#1E293B] text-slate-600 dark:text-[#94A3B8] text-xs font-medium px-2.5 py-1.5 transition"
                >
                  Yesterday
                </button>
              )}
            </div>

            {allowClear && (
              <button
                type="button"
                onClick={handleClear}
                className="rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-medium px-2.5 py-1.5 transition"
              >
                Clear
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className={className}>
      <div
        ref={containerRef}
        onClick={() => {
          if (disabled) return;
          if (!open) openCalendar();
          inputRef.current?.focus();
        }}
        className={`relative flex items-center rounded-xl border transition ${
          disabled
            ? 'bg-slate-100 dark:bg-[#0F172A] border-slate-200 dark:border-[#263247] opacity-75 cursor-not-allowed'
            : error
            ? 'bg-white dark:bg-[#111827] border-rose-400 dark:border-rose-500 ring-2 ring-rose-500/15'
            : open
            ? 'bg-white dark:bg-[#111827] border-[#7C3AED] ring-2 ring-[#7C3AED]/20'
            : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-[#263247] hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          value={text}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-invalid={Boolean(error)}
          onFocus={() => {
            isFocusedRef.current = true;
          }}
          onBlur={() => {
            isFocusedRef.current = false;
            commitTextValidation(text);
          }}
          onChange={handleInputChange}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          className={`w-full bg-transparent pl-3.5 pr-16 py-2.5 text-sm font-medium text-[#111827] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] tabular-nums focus:outline-none ${
            disabled ? 'cursor-not-allowed' : 'cursor-text'
          }`}
        />

        <div className="absolute right-2 flex items-center gap-0.5">
          {allowClear && text && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              title="Clear date"
              aria-label="Clear date"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              if (disabled) return;
              if (open) setOpen(false);
              else openCalendar();
            }}
            title={disabled ? 'Date locked' : 'Open calendar'}
            aria-label="Toggle calendar"
            className="p-1.5 rounded-lg text-[#7C3AED] dark:text-[#A78BFA] hover:bg-[#F5F3FF] dark:hover:bg-[#7C3AED]/15 disabled:text-slate-400 disabled:hover:bg-transparent transition"
          >
            {disabled ? <Lock className="w-4 h-4" /> : <CalendarDays className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 mt-1.5">
          {error}
        </p>
      )}

      {typeof document !== 'undefined' && createPortal(popupContent, document.body)}
    </div>
  );
}
