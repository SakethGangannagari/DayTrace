import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  X,
  BookText,
  CheckSquare,
  Loader2,
  AlertTriangle,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { searchAllApi } from '../../lib/apiService';
import { getCategoryMeta, getStatusMeta, isTaskOverdue } from '../../lib/constants';
import { formatShortDate, isPastCalendarDate } from '../../lib/dateUtils';
import { stripHtml } from '../../lib/sanitize';
import { useApp } from '../../context/AppContext';
import { HighlightText } from './HighlightText';

function buildEntryPreview(entry, query) {
  const candidates = [
    stripHtml(entry.contentHtml || ''),
    entry.workCompleted,
    entry.pendingWork,
    entry.learnedToday,
    entry.personalExperiences,
    entry.tomorrowPlan,
    (entry.tags || []).map((t) => `#${t}`).join(' '),
  ].filter(Boolean);
  const lowerQ = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  for (const field of candidates) {
    if (lowerQ.some((tok) => field.toLowerCase().includes(tok))) {
      return field.length > 105 ? `${field.slice(0, 105).trimEnd()}…` : field;
    }
  }
  const first = candidates[0] || '';
  return first.length > 105 ? `${first.slice(0, 105).trimEnd()}…` : first;
}

export function GlobalSearchBar() {
  const { todayDateStr } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  const [query, setQuery] = useState(() =>
    location.pathname === '/search' ? searchParams.get('q') || '' : ''
  );
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(null); // { type: 'auth'|'db', message }
  const [results, setResults] = useState({ entries: [], tasks: [], counts: { total: 0 } });
  const [activeIdx, setActiveIdx] = useState(-1);

  // Sync top search bar with /search?q=... URL parameter automatically
  useEffect(() => {
    if (location.pathname === '/search') {
      const urlQ = searchParams.get('q') || '';
      setQuery(urlQ);
    }
  }, [location.pathname, searchParams]);

  // Close dropdown on outside click
  useEffect(() => {
    const onMouseDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  // 300ms debounced live MySQL search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults({ entries: [], tasks: [], counts: { total: 0 } });
      setErrorState(null);
      setLoading(false);
      setActiveIdx(-1);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setErrorState(null);

    const timer = setTimeout(async () => {
      try {
        const res = await searchAllApi({ q: trimmed, limit: 5 });
        if (cancelled) return;
        setResults({
          entries: res.entries || [],
          tasks: res.tasks || [],
          counts: res.counts || { total: 0 },
        });
        setActiveIdx(-1);
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401) {
          setErrorState({
            type: 'auth',
            message: 'Session expired. Please sign in again to search.',
          });
        } else {
          setErrorState({
            type: 'db',
            message: err.message || 'Could not reach the search server.',
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const flatItems = useMemo(() => {
    const items = [];
    results.entries.forEach((e) => items.push({ kind: 'entry', data: e }));
    results.tasks.forEach((t) => items.push({ kind: 'task', data: t }));
    return items;
  }, [results]);

  const openItem = useCallback(
    (item) => {
      setOpen(false);
      if (item.kind === 'entry') {
        navigate(`/calendar?date=${item.data.date}`);
      } else {
        const target = item.data.dueDate
          ? `/search?q=${encodeURIComponent(item.data.title)}&type=tasks`
          : `/tasks`;
        navigate(target);
      }
    },
    [navigate]
  );

  const goFullSearch = useCallback(
    (rawQ) => {
      const trimmed = String(rawQ || '').trim();
      setOpen(false);
      navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
    },
    [navigate]
  );

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open && query.trim()) setOpen(true);
      setActiveIdx((prev) =>
        flatItems.length === 0 ? -1 : (prev + 1) % flatItems.length
      );
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) =>
        flatItems.length === 0 ? -1 : (prev - 1 + flatItems.length) % flatItems.length
      );
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (open && activeIdx >= 0 && flatItems[activeIdx]) {
        openItem(flatItems[activeIdx]);
      } else {
        goFullSearch(query);
      }
    }
  };

  const handleClear = () => {
    setQuery('');
    setResults({ entries: [], tasks: [], counts: { total: 0 } });
    setErrorState(null);
    setOpen(false);
    if (location.pathname === '/search') {
      navigate('/search', { replace: true });
    }
    inputRef.current?.focus();
  };

  const showDropdown = open && query.trim().length > 0;

  return (
    <div ref={wrapRef} className="relative w-full max-w-[340px] sm:max-w-[360px]">
      <div
        className={`flex items-center gap-2 rounded-xl border bg-white dark:bg-[#151F32] px-3 py-1.5 transition ${
          open
            ? 'border-[#7C3AED] ring-2 ring-[#7C3AED]/20'
            : 'border-slate-200/80 dark:border-[#263247] hover:border-brand-300 dark:hover:border-slate-600'
        }`}
      >
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setOpen(true);
            if (location.pathname === '/search') {
              navigate(val.trim() ? `/search?q=${encodeURIComponent(val)}` : '/search', {
                replace: true,
              });
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search diaries, tasks, tags..."
          aria-label="Global search"
          className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none"
        />
        {loading && <Loader2 className="w-3.5 h-3.5 text-[#7C3AED] animate-spin shrink-0" />}
        {query && !loading && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="p-0.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-white transition shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Floating Search Results Dropdown */}
      <AnimatePresence>
        {showDropdown && (
          <motion.div
            role="listbox"
            aria-label="Search suggestions"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="absolute left-0 right-0 sm:w-[440px] mt-2 z-50 rounded-2xl bg-[#0F172A] border border-[#263247] shadow-2xl overflow-hidden"
          >
            {loading && flatItems.length === 0 ? (
              <div className="p-5 flex items-center justify-center gap-2.5 text-xs text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin text-[#A78BFA]" />
                Searching your records...
              </div>
            ) : errorState ? (
              <div className="p-4 flex items-start gap-2.5 text-xs text-rose-300">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-rose-200">
                    {errorState.type === 'auth' ? 'Authentication Error' : 'Database Error'}
                  </div>
                  <p className="mt-0.5 text-rose-300/90">{errorState.message}</p>
                </div>
              </div>
            ) : flatItems.length === 0 ? (
              <div className="p-5 text-center space-y-1">
                <p className="text-sm font-medium text-white">No matching records</p>
                <p className="text-xs text-slate-400">
                  No diary entries or tasks matched “{query.trim()}”.
                </p>
              </div>
            ) : (
              <div className="max-h-[420px] overflow-y-auto divide-y divide-[#1E293B]">
                {/* Diary Entries Group */}
                {results.entries.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>Diary Entries</span>
                      <span className="tabular-nums">{results.counts.entries}</span>
                    </div>
                    <div className="space-y-0.5">
                      {results.entries.map((entry, idx) => {
                        const isFocused = activeIdx === idx;
                        const cat = getCategoryMeta(entry.category);
                        const locked = isPastCalendarDate(entry.date, todayDateStr);
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onMouseEnter={() => setActiveIdx(idx)}
                            onClick={() => openItem({ kind: 'entry', data: entry })}
                            className={`w-full text-left flex items-start gap-3 px-2.5 py-2.5 rounded-xl transition ${
                              isFocused ? 'bg-[#1E293B]' : 'hover:bg-[#1E293B]/70'
                            }`}
                          >
                            <div className="w-8 h-8 rounded-lg bg-[#7C3AED]/20 text-[#C4B5FD] flex items-center justify-center shrink-0 mt-0.5">
                              <BookText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-white truncate">
                                  <HighlightText text={entry.title} query={query} />
                                </span>
                                {locked && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                              </div>
                              <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                                <HighlightText
                                  text={buildEntryPreview(entry, query)}
                                  query={query}
                                />
                              </p>
                              <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400 tabular-nums">
                                <span>{formatShortDate(entry.date)}</span>
                                <span>•</span>
                                <span style={{ color: cat.color }}>{cat.label}</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Tasks Group */}
                {results.tasks.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>Tasks</span>
                      <span className="tabular-nums">{results.counts.tasks}</span>
                    </div>
                    <div className="space-y-0.5">
                      {results.tasks.map((task, idx) => {
                        const globalIdx = results.entries.length + idx;
                        const isFocused = activeIdx === globalIdx;
                        const statusMeta = getStatusMeta(task.status);
                        const cat = getCategoryMeta(task.category);
                        const overdue = isTaskOverdue(task, todayDateStr);
                        return (
                          <button
                            key={task.id}
                            type="button"
                            onMouseEnter={() => setActiveIdx(globalIdx)}
                            onClick={() => openItem({ kind: 'task', data: task })}
                            className={`w-full text-left flex items-start gap-3 px-2.5 py-2.5 rounded-xl transition ${
                              isFocused ? 'bg-[#1E293B]' : 'hover:bg-[#1E293B]/70'
                            }`}
                          >
                            <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0 mt-0.5">
                              <CheckSquare className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-white truncate">
                                  <HighlightText text={task.title} query={query} />
                                </span>
                                <span
                                  className="text-[10px] font-semibold shrink-0"
                                  style={{ color: overdue ? '#EF4444' : statusMeta.color }}
                                >
                                  {overdue ? 'Overdue' : statusMeta.label}
                                </span>
                              </div>
                              {task.description && (
                                <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                                  <HighlightText text={task.description} query={query} />
                                </p>
                              )}
                              <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400 tabular-nums">
                                <span>
                                  {task.dueDate ? formatShortDate(task.dueDate) : 'No due date'}
                                </span>
                                <span>•</span>
                                <span style={{ color: cat.color }}>{cat.label}</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Footer */}
            {!errorState && (
              <button
                type="button"
                onClick={() => goFullSearch(query)}
                className="w-full px-4 py-2.5 border-t border-[#263247] bg-[#101828] hover:bg-[#1E293B] flex items-center justify-between text-xs font-medium text-[#C4B5FD] transition"
              >
                <span>View all results for “{query.trim()}”</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
