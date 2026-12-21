import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Check, Search } from 'lucide-react';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const YEAR_MIN = 1900;
const YEAR_MAX = 2100;
const ALL_YEARS = Array.from({ length: YEAR_MAX - YEAR_MIN + 1 }, (_, i) => YEAR_MIN + i);

export function MonthDropdown({ value, onChange }) {
  const wrapRef = useRef(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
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
  }, [open]);

  const currentLabel = MONTHS[value - 1] || 'January';

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select month"
        className={`inline-flex items-center justify-between gap-2.5 min-w-[144px] px-3.5 py-2 rounded-[10px] border text-sm font-semibold transition-all duration-150 ${
          open
            ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/20 bg-white dark:bg-[#111827] text-[#111827] dark:text-[#F8FAFC]'
            : 'border-slate-200 dark:border-[#263247] bg-white dark:bg-[#111827] text-[#111827] dark:text-[#F8FAFC] hover:border-[#7C3AED]/50'
        }`}
      >
        <span>{currentLabel}</span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 dark:text-[#94A3B8] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#7C3AED]' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label="Months"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="absolute left-0 top-full mt-2 z-40 w-48 rounded-[10px] bg-[#0F172A] border border-[#263247] shadow-2xl p-1.5 max-h-72 overflow-y-auto"
          >
            {MONTHS.map((name, idx) => {
              const monthNum = idx + 1;
              const selected = monthNum === value;
              return (
                <button
                  key={name}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(monthNum);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors duration-150 ${
                    selected
                      ? 'bg-[#7C3AED] text-white font-semibold'
                      : 'text-slate-300 hover:bg-[#1E293B] hover:text-white'
                  }`}
                >
                  <span>{name}</span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function YearDropdown({ value, onChange }) {
  const wrapRef = useRef(null);
  const listRef = useRef(null);
  const selectedRef = useRef(null);
  const searchRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const filteredYears = useMemo(() => {
    const q = search.trim();
    if (!q) return ALL_YEARS;
    return ALL_YEARS.filter((y) => String(y).includes(q));
  }, [search]);

  useEffect(() => {
    if (!open) {
      setSearch('');
      return undefined;
    }
    const onMouseDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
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
  }, [open]);

  // Auto-scroll to currently selected year whenever dropdown opens
  useLayoutEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      if (selectedRef.current && listRef.current) {
        const container = listRef.current;
        const item = selectedRef.current;
        container.scrollTop =
          item.offsetTop - container.clientHeight / 2 + item.clientHeight / 2;
      }
      searchRef.current?.focus();
    });
  }, [open]);

  const commitTypedYear = () => {
    const num = Number(search.trim());
    if (Number.isInteger(num) && num >= YEAR_MIN && num <= YEAR_MAX) {
      onChange(num);
      setOpen(false);
    } else if (filteredYears.length === 1) {
      onChange(filteredYears[0]);
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select year"
        className={`inline-flex items-center justify-between gap-2.5 min-w-[100px] px-3.5 py-2 rounded-[10px] border text-sm font-semibold tabular-nums transition-all duration-150 ${
          open
            ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/20 bg-white dark:bg-[#111827] text-[#111827] dark:text-[#F8FAFC]'
            : 'border-slate-200 dark:border-[#263247] bg-white dark:bg-[#111827] text-[#111827] dark:text-[#F8FAFC] hover:border-[#7C3AED]/50'
        }`}
      >
        <span>{value}</span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 dark:text-[#94A3B8] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#7C3AED]' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Select year"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="absolute left-0 top-full mt-2 z-40 w-44 rounded-[10px] bg-[#0F172A] border border-[#263247] shadow-2xl overflow-hidden"
          >
            {/* Search / Manual Year Input */}
            <div className="p-2 border-b border-[#263247]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchRef}
                  type="text"
                  inputMode="numeric"
                  value={search}
                  onChange={(e) => setSearch(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTypedYear();
                    }
                  }}
                  placeholder="Type year..."
                  aria-label="Search or type year"
                  className="w-full rounded-lg bg-[#1E293B] border border-[#334155] pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
            </div>

            {/* Scrollable 1900–2100 list */}
            <div
              ref={listRef}
              role="listbox"
              aria-label="Years 1900 to 2100"
              className="p-1.5 max-h-60 overflow-y-auto"
            >
              {filteredYears.length === 0 ? (
                <div className="px-3 py-4 text-center text-[11px] text-slate-400">
                  Enter 1900–2100
                </div>
              ) : (
                filteredYears.map((yr) => {
                  const selected = yr === value;
                  return (
                    <button
                      key={yr}
                      ref={selected ? selectedRef : null}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onChange(yr);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs font-medium tabular-nums transition-colors duration-150 ${
                        selected
                          ? 'bg-[#7C3AED] text-white font-semibold'
                          : 'text-slate-300 hover:bg-[#1E293B] hover:text-white'
                      }`}
                    >
                      <span>{yr}</span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
