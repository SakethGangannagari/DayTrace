import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { getStatusMeta } from '../../lib/constants';

const QUICK_PERCENTS = [0, 25, 50, 75, 100];

export function getProgressSyncPreview(pct) {
  if (pct === 0) return 'Pending';
  if (pct === 100) return 'Completed';
  return 'In Progress';
}

export function TaskProgressControl({
  value,
  status,
  isOverdue = false,
  onCommit,
  compact = false,
}) {
  const triggerRef = useRef(null);
  const popRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? 0);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 244, placement: 'bottom' });

  const isUnset = value === null || value === undefined;
  const displayPct = isUnset ? 0 : Math.min(100, Math.max(0, Number(value)));
  const statusMeta = getStatusMeta(status);
  const barColor =
    status === 'completed'
      ? '#10B981'
      : isOverdue
      ? '#EF4444'
      : status === 'on_hold'
      ? '#A855F7'
      : status === 'in_progress'
      ? '#3B82F6'
      : '#F59E0B';

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = 248;
    const estHeight = 148;
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const openAbove = spaceBelow < estHeight && rect.top > estHeight;

    let left = rect.left;
    if (left + width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - width - 12);
    }
    if (left < 12) left = 12;

    const top = openAbove
      ? Math.max(12, rect.top - estHeight - 6)
      : Math.min(window.innerHeight - estHeight - 12, rect.bottom + 6);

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

  useEffect(() => {
    if (!open) return undefined;
    setDraft(isUnset ? 0 : displayPct);
    const onMouseDown = (e) => {
      if (triggerRef.current?.contains(e.target) || popRef.current?.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, displayPct, isUnset]);

  const applyPct = (pct) => {
    const clamped = Math.min(100, Math.max(0, Math.round(Number(pct))));
    setDraft(clamped);
    onCommit?.(clamped);
    setOpen(false);
  };

  const popover = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popRef}
          role="dialog"
          aria-label="Update task progress"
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
          className="rounded-xl bg-[#0F172A] border border-[#263247] shadow-2xl p-3.5 space-y-3 select-none"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">Task Progress</span>
            <span className="tabular-nums font-bold text-[#A78BFA]">{draft}%</span>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={draft}
            onChange={(e) => setDraft(Number(e.target.value))}
            onMouseUp={(e) => onCommit?.(Number(e.currentTarget.value))}
            onTouchEnd={(e) => onCommit?.(Number(e.currentTarget.value))}
            onKeyUp={(e) => {
              if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
                onCommit?.(Number(e.currentTarget.value));
              }
            }}
            className="w-full accent-[#7C3AED] cursor-pointer h-1.5"
          />

          <div className="grid grid-cols-5 gap-1">
            {QUICK_PERCENTS.map((p) => {
              const active = !isUnset && draft === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyPct(p)}
                  className={`rounded-md py-1 text-[11px] font-semibold tabular-nums transition ${
                    active
                      ? 'bg-[#7C3AED] text-white'
                      : 'bg-[#1E293B] text-slate-300 hover:bg-[#334155] hover:text-white'
                  }`}
                >
                  {p}%
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-[#263247]">
            <span>Syncs status to</span>
            <span className="font-semibold text-slate-200">{getProgressSyncPreview(draft)}</span>
          </div>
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
        title="Click to adjust progress"
        className={`group flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition ${
          compact ? 'w-full' : 'min-w-[116px]'
        }`}
      >
        <div className="flex-1 h-1.5 rounded-full bg-slate-200/80 dark:bg-[#263247] overflow-hidden min-w-[54px]">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${isUnset ? 0 : displayPct}%`,
              backgroundColor: statusMeta ? barColor : '#7C3AED',
            }}
          />
        </div>
        <span className="text-[11px] font-semibold tabular-nums text-slate-600 dark:text-[#94A3B8] group-hover:text-[#7C3AED] dark:group-hover:text-[#C4B5FD] whitespace-nowrap">
          {isUnset ? 'Set %' : `${displayPct}%`}
        </span>
      </button>

      {typeof document !== 'undefined' && createPortal(popover, document.body)}
    </>
  );
}
