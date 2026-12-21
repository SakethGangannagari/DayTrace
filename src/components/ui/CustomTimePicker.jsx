import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Clock, X } from 'lucide-react';
import { format24To12, parseTimeInput, parts12To24, parts24To12 } from '../../lib/timeUtils';

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES_ALL = Array.from({ length: 60 }, (_, i) => i);

export function CustomTimePicker({
  value = '', // 24-hour "HH:MM" or ""
  onChange,
  onValidationChange,
  placeholder = 'hh:mm AM/PM',
  id,
  ariaLabel = 'Time picker',
  disabled = false,
  allowClear = true,
}) {
  const anchorRef = useRef(null);
  const inputRef = useRef(null);
  const popRef = useRef(null);
  const hourListRef = useRef(null);
  const minListRef = useRef(null);
  const isFocusedRef = useRef(false);
  const lastValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onValRef = useRef(onValidationChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    onValRef.current = onValidationChange;
  }, [onValidationChange]);

  const [text, setText] = useState(() => format24To12(value));
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 280, placement: 'bottom' });
  const [draft, setDraft] = useState(() => parts24To12(value || '09:00'));

  useEffect(() => {
    if (lastValueRef.current === value) return;
    lastValueRef.current = value;
    if (isFocusedRef.current) return;
    setText(format24To12(value));
    setError('');
    if (value) setDraft(parts24To12(value));
    onValRef.current?.({ valid: true, error: '' });
  }, [value]);

  const updatePosition = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(284, window.innerWidth - 24);
    const estHeight = 296;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const openAbove = spaceBelow < estHeight && rect.top > estHeight;

    let left = rect.left;
    if (left + width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - width - 12);
    }
    if (left < 12) left = 12;

    const top = openAbove
      ? Math.max(12, rect.top - estHeight - 6)
      : Math.min(Math.max(12, window.innerHeight - estHeight - 12), rect.bottom + 6);

    setPos({ top, left, width, placement: openAbove ? 'top' : 'bottom' });
  }, []);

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

  // Auto-scroll selected hour & minute into center when popup opens
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      const hBtn = hourListRef.current?.querySelector(`[data-hour="${draft.hour12}"]`);
      hBtn?.scrollIntoView({ block: 'center', behavior: 'instant' });
      const mBtn = minListRef.current?.querySelector(`[data-minute="${draft.minute}"]`);
      mBtn?.scrollIntoView({ block: 'center', behavior: 'instant' });
    }, 30);
    return () => clearTimeout(timer);
    // Only auto-scroll on open transition
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (e) => {
      if (anchorRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleOpen = () => {
    if (disabled) return;
    const parsed = parseTimeInput(text);
    if (parsed.valid && parsed.hhmm) {
      setDraft(parts24To12(parsed.hhmm));
    } else if (value) {
      setDraft(parts24To12(value));
    } else {
      setDraft({ hour12: 9, minute: 0, period: 'AM' });
    }
    setOpen(true);
  };

  const handleApply = () => {
    const hhmm = parts12To24(draft.hour12, draft.minute, draft.period);
    const display = format24To12(hhmm);
    lastValueRef.current = hhmm;
    setText(display);
    setError('');
    onValRef.current?.({ valid: true, error: '' });
    onChangeRef.current?.(hhmm);
    setOpen(false);
  };

  const handleCancel = () => {
    setDraft(parts24To12(value || '09:00'));
    setOpen(false);
  };

  const commitManual = (raw) => {
    const res = parseTimeInput(raw);
    if (!raw.trim()) {
      if (!allowClear && value) {
        setText(format24To12(value));
        return;
      }
      lastValueRef.current = '';
      setText('');
      setError('');
      onValRef.current?.({ valid: true, error: '' });
      onChangeRef.current?.('');
      return;
    }
    if (res.valid) {
      lastValueRef.current = res.hhmm;
      setText(res.display);
      setDraft(parts24To12(res.hhmm));
      setError('');
      onValRef.current?.({ valid: true, error: '' });
      onChangeRef.current?.(res.hhmm);
    } else {
      setError(res.error);
      onValRef.current?.({ valid: false, error: res.error });
    }
  };

  const handleClear = () => {
    lastValueRef.current = '';
    setText('');
    setError('');
    onValRef.current?.({ valid: true, error: '' });
    onChangeRef.current?.('');
    setOpen(false);
    inputRef.current?.focus();
  };

  const previewTime = format24To12(parts12To24(draft.hour12, draft.minute, draft.period));

  const popover = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popRef}
          role="dialog"
          aria-label={ariaLabel}
          initial={{ opacity: 0, y: pos.placement === 'top' ? 6 : -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: pos.placement === 'top' ? 4 : -4, scale: 0.98 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            top: `${pos.top}px`,
            left: `${pos.left}px`,
            width: `${pos.width}px`,
            zIndex: 90,
          }}
          className="rounded-2xl bg-white dark:bg-[#101828] border border-slate-200 dark:border-[#263247] shadow-2xl p-3.5 select-none space-y-3"
        >
          {/* Selected preview */}
          <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-100 dark:border-[#263247]">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
              <Clock className="w-3.5 h-3.5 text-[#7C3AED]" />
              Select Time
            </span>
            <span className="text-xs font-bold tabular-nums text-[#7C3AED] dark:text-[#C4B5FD]">
              {previewTime}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {/* Hours 01 - 12 */}
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#64748B] text-center mb-1">
                Hour
              </div>
              <div
                ref={hourListRef}
                className="max-h-44 overflow-y-auto space-y-0.5 pr-1"
              >
                {HOURS_12.map((h) => {
                  const active = draft.hour12 === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      data-hour={h}
                      onClick={() => setDraft((prev) => ({ ...prev, hour12: h }))}
                      className={`w-full py-1.5 rounded-lg text-xs font-medium tabular-nums transition ${
                        active
                          ? 'bg-[#7C3AED] text-white font-semibold shadow-sm'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                      }`}
                    >
                      {String(h).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Minutes 00 - 59 */}
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#64748B] text-center mb-1">
                Min
              </div>
              <div
                ref={minListRef}
                className="max-h-44 overflow-y-auto space-y-0.5 pr-1"
              >
                {MINUTES_ALL.map((m) => {
                  const active = draft.minute === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      data-minute={m}
                      onClick={() => setDraft((prev) => ({ ...prev, minute: m }))}
                      className={`w-full py-1.5 rounded-lg text-xs font-medium tabular-nums transition ${
                        active
                          ? 'bg-[#7C3AED] text-white font-semibold shadow-sm'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                      }`}
                    >
                      {String(m).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AM / PM */}
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#64748B] text-center mb-1">
                Period
              </div>
              <div className="space-y-1.5 pt-0.5">
                {['AM', 'PM'].map((p) => {
                  const active = draft.period === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, period: p }))}
                      className={`w-full py-2.5 rounded-lg text-xs font-semibold transition ${
                        active
                          ? 'bg-[#7C3AED] text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-[#1E293B] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#334155]'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-[#263247]">
            {allowClear ? (
              <button
                type="button"
                onClick={handleClear}
                className="text-xs font-medium text-slate-400 hover:text-rose-500 transition"
              >
                Clear
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCancel}
                className="rounded-lg border border-slate-200 dark:border-[#263247] px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="rounded-lg bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-semibold px-3 py-1.5 shadow-sm transition"
              >
                Apply
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div>
      <div
        ref={anchorRef}
        onClick={() => {
          if (disabled) return;
          if (!open) handleOpen();
          inputRef.current?.focus();
        }}
        className={`relative flex items-center rounded-xl border bg-white dark:bg-[#111827] transition ${
          disabled
            ? 'opacity-60 cursor-not-allowed border-slate-200 dark:border-[#263247]'
            : error
            ? 'border-rose-400 dark:border-rose-500 ring-2 ring-rose-500/15'
            : open
            ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/20'
            : 'border-slate-200 dark:border-[#263247] hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          disabled={disabled}
          value={text}
          placeholder={placeholder}
          aria-label={ariaLabel}
          autoComplete="off"
          onFocus={() => {
            isFocusedRef.current = true;
          }}
          onBlur={() => {
            isFocusedRef.current = false;
            commitManual(text);
          }}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitManual(text);
              setOpen(false);
            } else if (e.key === 'Escape' && open) {
              e.preventDefault();
              setOpen(false);
            }
          }}
          className="w-full bg-transparent pl-3.5 pr-16 py-2.5 text-sm font-medium text-[#111827] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] tabular-nums focus:outline-none"
        />

        <div className="absolute right-2 flex items-center gap-0.5">
          {allowClear && text && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              aria-label="Clear time"
              title="Clear time"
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
              else handleOpen();
            }}
            aria-label="Toggle time picker"
            title="Pick time"
            className="p-1.5 rounded-lg text-[#7C3AED] dark:text-[#A78BFA] hover:bg-[#F5F3FF] dark:hover:bg-[#7C3AED]/15 transition"
          >
            <Clock className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 mt-1">
          {error}
        </p>
      )}

      {typeof document !== 'undefined' && createPortal(popover, document.body)}
    </div>
  );
}
