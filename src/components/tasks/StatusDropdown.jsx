import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CircleDashed,
  LoaderCircle,
  CheckCircle2,
  PauseCircle,
  AlertCircle,
  Check,
  ChevronDown,
} from 'lucide-react';
import { OVERDUE_STATUS_META, TASK_STATUSES, getStatusMeta } from '../../lib/constants';

export const STATUS_ICONS = {
  pending: CircleDashed,
  in_progress: LoaderCircle,
  completed: CheckCircle2,
  on_hold: PauseCircle,
  overdue: AlertCircle,
};

export function StatusDropdown({
  value,
  onChange,
  isOverdue = false,
  size = 'sm',
  fullWidth = false,
  ariaLabel = 'Change task status',
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 196, placement: 'bottom' });
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, TASK_STATUSES.findIndex((s) => s.id === value))
  );

  const meta = getStatusMeta(value);
  const showOverdue = isOverdue && value !== 'completed';
  const TriggerIcon = STATUS_ICONS[showOverdue ? 'overdue' : value] || CircleDashed;
  const triggerColor = showOverdue ? OVERDUE_STATUS_META.color : meta.color;
  const triggerLabel = showOverdue ? OVERDUE_STATUS_META.label : meta.label;
  const triggerBadge = showOverdue ? OVERDUE_STATUS_META.badge : meta.badge;

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = fullWidth ? Math.max(rect.width, 196) : 196;
    const estHeight = 204;
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const openAbove = spaceBelow < estHeight && rect.top > estHeight;

    let left = fullWidth ? rect.left : rect.right - menuWidth;
    if (left < 10) left = 10;
    if (left + menuWidth > window.innerWidth - 10) {
      left = Math.max(10, window.innerWidth - menuWidth - 10);
    }

    const top = openAbove
      ? Math.max(10, rect.top - estHeight - 6)
      : Math.min(window.innerHeight - estHeight - 10, rect.bottom + 6);

    setPos({ top, left, width: menuWidth, placement: openAbove ? 'top' : 'bottom' });
  }, [fullWidth]);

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
    setActiveIndex(Math.max(0, TASK_STATUSES.findIndex((s) => s.id === value)));
    const onMouseDown = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % TASK_STATUSES.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + TASK_STATUSES.length) % TASK_STATUSES.length);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const chosen = TASK_STATUSES[activeIndex];
        if (chosen) {
          if (chosen.id !== value) onChange?.(chosen.id);
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, activeIndex, onChange, value]);

  const handleSelect = (statusId) => {
    if (statusId !== value) onChange?.(statusId);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const sizeClass =
    size === 'md'
      ? 'px-3.5 py-2.5 text-sm rounded-xl justify-between'
      : 'px-2.5 py-1 text-[11px] rounded-lg';

  const menu = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={menuRef}
          role="listbox"
          aria-label={ariaLabel}
          initial={{ opacity: 0, y: pos.placement === 'top' ? 5 : -5, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: pos.placement === 'top' ? 4 : -4, scale: 0.97 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            top: `${pos.top}px`,
            left: `${pos.left}px`,
            width: `${pos.width}px`,
            zIndex: 85,
          }}
          className="rounded-[12px] bg-[#0F172A] border border-[#263247] shadow-2xl p-1.5 select-none"
        >
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Set Status
          </div>
          {TASK_STATUSES.map((status, idx) => {
            const Icon = STATUS_ICONS[status.id];
            const isSelected = value === status.id;
            const isFocused = activeIndex === idx;
            return (
              <button
                key={status.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelect(status.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors duration-150 ${
                  isSelected
                    ? 'bg-[#1E293B] text-white'
                    : isFocused
                    ? 'bg-[#1E293B]/80 text-slate-100'
                    : 'text-slate-300 hover:bg-[#1E293B]/70 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={{ color: status.color }}
                  />
                  <span>{status.label}</span>
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />}
              </button>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`inline-flex items-center gap-1.5 border font-medium transition-all duration-150 hover:brightness-95 dark:hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30 ${sizeClass} ${
          fullWidth ? 'w-full' : ''
        } ${triggerBadge}`}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          <TriggerIcon className="w-3.5 h-3.5 shrink-0" style={{ color: triggerColor }} />
          <span className="truncate">
            {showOverdue ? `${triggerLabel} · ${meta.label}` : triggerLabel}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 opacity-70 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' && createPortal(menu, document.body)}
    </>
  );
}
