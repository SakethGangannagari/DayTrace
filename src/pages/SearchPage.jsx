import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Star,
  X,
  SlidersHorizontal,
  Image as ImageIcon,
  BookText,
  CheckSquare,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Calendar,
  Lock,
  PenSquare,
  Plus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { searchAllApi } from '../lib/apiService';
import {
  CATEGORIES,
  MOODS,
  getPriorityMeta,
  getStatusMeta,
  isTaskOverdue,
} from '../lib/constants';
import { formatShortDate, isPastCalendarDate } from '../lib/dateUtils';
import { getExcerpt } from '../lib/sanitize';
import { EntryReaderModal } from '../components/diary/EntryReaderModal';
import { CategoryBadge, MoodBadge } from '../components/diary/MoodBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { CustomDatePicker } from '../components/ui/CustomDatePicker';
import { HighlightText } from '../components/search/HighlightText';

const PAGE_LIMIT = 24;

export function SearchPage() {
  const { entries: liveEntries, todayDateStr, toggleFavorite, deleteEntry } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get('type');
    return t === 'entries' || t === 'tasks' ? t : 'all';
  });
  const [category, setCategory] = useState('all');
  const [mood, setMood] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [fromValid, setFromValid] = useState(true);
  const [toValid, setToValid] = useState(true);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [hasPhotosOnly, setHasPhotosOnly] = useState(false);
  const [sortBy, setSortBy] = useState('newest');

  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorState, setErrorState] = useState(null); // { type: 'auth' | 'db' | 'validation', message }
  const [data, setData] = useState({
    entries: [],
    tasks: [],
    counts: { entries: 0, tasks: 0, total: 0, userTotalEntries: 0, userTotalTasks: 0 },
    pagination: { hasMoreEntries: false, hasMoreTasks: false },
  });
  const [readerEntry, setReaderEntry] = useState(null);
  const [debouncedQuery, setDebouncedQuery] = useState(query);

  // Sync URL ?q=... and ?type=... when navigating from top global search bar
  useEffect(() => {
    const urlQ = searchParams.get('q') || '';
    const urlType = searchParams.get('type');
    setQuery(urlQ);
    setDebouncedQuery(urlQ);
    if (urlType === 'entries' || urlType === 'tasks' || urlType === 'all') {
      setActiveTab(urlType);
    }
  }, [searchParams]);

  // 300ms debounce for keyword typing inside Search page
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const dateRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);

  const runSearch = useCallback(
    async ({ targetPage = 1, append = false } = {}) => {
      if (!fromValid || !toValid) return;
      if (dateRangeInvalid) {
        setErrorState({
          type: 'validation',
          message: 'From Date cannot be later than To Date.',
        });
        setLoading(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);
      setErrorState(null);

      try {
        const res = await searchAllApi({
          q: debouncedQuery.trim(),
          type: 'all', // Fetch counts for all tabs consistently
          category,
          mood,
          from: fromDate,
          to: toDate,
          favorite: favoritesOnly ? 'true' : '',
          hasPhotos: hasPhotosOnly ? 'true' : '',
          sort: sortBy,
          page: targetPage,
          limit: PAGE_LIMIT,
        });

        setData((prev) => ({
          entries: append ? [...prev.entries, ...(res.entries || [])] : res.entries || [],
          tasks: append ? [...prev.tasks, ...(res.tasks || [])] : res.tasks || [],
          counts: res.counts || prev.counts,
          pagination: res.pagination || prev.pagination,
        }));
      } catch (err) {
        if (err.status === 401) {
          setErrorState({
            type: 'auth',
            message: 'Your session expired. Please sign in again to search your records.',
          });
        } else if (err.status === 400) {
          setErrorState({
            type: 'validation',
            message: err.message || 'Invalid search filter values.',
          });
        } else {
          setErrorState({
            type: 'db',
            message:
              err.message ||
              'Unable to connect to the database right now. Please try again.',
          });
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [
      debouncedQuery,
      category,
      mood,
      fromDate,
      toDate,
      favoritesOnly,
      hasPhotosOnly,
      sortBy,
      fromValid,
      toValid,
      dateRangeInvalid,
    ]
  );

  useEffect(() => {
    runSearch({ targetPage: 1, append: false });
  }, [runSearch]);

  const hasFilters = Boolean(
    query.trim() ||
      category !== 'all' ||
      mood !== 'all' ||
      fromDate ||
      toDate ||
      favoritesOnly ||
      hasPhotosOnly
  );

  const clearAll = () => {
    setQuery('');
    setDebouncedQuery('');
    setCategory('all');
    setMood('all');
    setFromDate('');
    setToDate('');
    setFromValid(true);
    setToValid(true);
    setFavoritesOnly(false);
    setHasPhotosOnly(false);
    setActiveTab('all');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const handleLoadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    runSearch({ targetPage: nextPage, append: true });
  };

  const visibleEntries = activeTab === 'tasks' ? [] : data.entries;
  const visibleTasks = activeTab === 'entries' ? [] : data.tasks;
  const noUserRecordsAtAll =
    data.counts.userTotalEntries === 0 && data.counts.userTotalTasks === 0;
  const activeResultCount =
    activeTab === 'entries'
      ? data.counts.entries
      : activeTab === 'tasks'
      ? data.counts.tasks
      : data.counts.total;

  // Merge live favourite/delete changes onto reader entry
  const resolvedReaderEntry = readerEntry
    ? liveEntries.find((e) => e.id === readerEntry.id) || readerEntry
    : null;

  const tabs = [
    { id: 'all', label: 'All', count: data.counts.total },
    { id: 'entries', label: 'Diary Entries', count: data.counts.entries },
    { id: 'tasks', label: 'Tasks', count: data.counts.tasks },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#F8FAFC] tracking-tight">
          Search & Filter
        </h1>
        <p className="text-sm text-slate-500 dark:text-[#94A3B8] mt-1">
          Search across diary entries, reflections, tags, photo captions, and tasks. Historical dates remain searchable and viewable.
        </p>
      </div>

      {/* Filter Panel */}
      <div className="dt-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                const val = e.target.value;
                setQuery(val);
                const nextParams = new URLSearchParams(searchParams);
                if (val.trim()) nextParams.set('q', val);
                else nextParams.delete('q');
                setSearchParams(nextParams, { replace: true });
              }}
              placeholder="Search titles, content, work notes, tags, or dates (DD-MM-YYYY)..."
              className="dt-input pl-10 pr-9"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.delete('q');
                  setSearchParams(nextParams, { replace: true });
                }}
                aria-label="Clear search query"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort results"
            className="dt-input sm:w-44"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title (A–Z)</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="dt-input py-2"
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Mood
            </label>
            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="dt-input py-2"
            >
              <option value="all">All Moods</option>
              {MOODS.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              From Date
            </label>
            <CustomDatePicker
              value={fromDate}
              todayDateStr={todayDateStr}
              allowClear
              required={false}
              ariaLabel="From Date"
              onChange={(iso) => setFromDate(iso)}
              onValidationChange={(st) => setFromValid(st.valid)}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              To Date
            </label>
            <CustomDatePicker
              value={toDate}
              todayDateStr={todayDateStr}
              allowClear
              required={false}
              ariaLabel="To Date"
              onChange={(iso) => setToDate(iso)}
              onValidationChange={(st) => setToValid(st.valid)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#263247]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFavoritesOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition ${
                favoritesOnly
                  ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-300'
                  : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-[#263247] text-slate-600 dark:text-[#94A3B8]'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-amber-400 text-amber-400' : ''}`} />
              Favourites only
            </button>
            <button
              type="button"
              onClick={() => setHasPhotosOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition ${
                hasPhotosOnly
                  ? 'bg-[#F5F3FF] dark:bg-[#7C3AED]/15 border-[#7C3AED]/50 text-[#6D28D9] dark:text-[#C4B5FD]'
                  : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-[#263247] text-slate-600 dark:text-[#94A3B8]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              With photos
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
              {loading ? 'Searching...' : `${activeResultCount} ${activeResultCount === 1 ? 'result' : 'results'}`}
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#7C3AED] dark:text-[#C4B5FD] hover:underline"
              >
                <X className="w-3.5 h-3.5" /> Reset Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Result Type Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                const nextParams = new URLSearchParams(searchParams);
                if (tab.id === 'all') nextParams.delete('type');
                else nextParams.set('type', tab.id);
                setSearchParams(nextParams, { replace: true });
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-[#7C3AED] text-white shadow-sm'
                  : 'bg-white dark:bg-[#151F32] border border-slate-200 dark:border-[#263247] text-slate-600 dark:text-[#94A3B8] hover:border-[#7C3AED]/40'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-[#111827] text-slate-500 dark:text-[#94A3B8]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Distinct Loading / Error / Empty / Results States */}
      {loading ? (
        <div className="dt-card py-16 flex flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-[#94A3B8]">
          <Loader2 className="w-6 h-6 animate-spin text-[#7C3AED]" />
          <span>Loading results...</span>
        </div>
      ) : errorState ? (
        <div className="dt-card p-8 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
            {errorState.type === 'auth'
              ? 'Authentication Required'
              : errorState.type === 'validation'
              ? 'Invalid Filter Range'
              : 'Database Connection Error'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-[#94A3B8] max-w-md">
            {errorState.message}
          </p>
          {errorState.type === 'auth' ? (
            <Link to="/login" className="dt-btn-primary mt-1">Sign in</Link>
          ) : (
            <button
              type="button"
              onClick={() => runSearch({ targetPage: 1, append: false })}
              className="dt-btn-secondary mt-1"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Search
            </button>
          )}
        </div>
      ) : noUserRecordsAtAll ? (
        <div className="dt-card">
          <EmptyState
            icon={BookText}
            title="No records created yet"
            description="Start by writing your first diary entry or adding a work task. Everything you save will be searchable right here."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Link to="/write" className="dt-btn-primary">
                  <PenSquare className="w-4 h-4" /> Write Diary
                </Link>
                <Link to="/tasks" className="dt-btn-secondary">
                  <Plus className="w-4 h-4" /> Add Task
                </Link>
              </div>
            }
          />
        </div>
      ) : visibleEntries.length === 0 && visibleTasks.length === 0 ? (
        <div className="dt-card">
          <EmptyState
            icon={SlidersHorizontal}
            title="No matching records"
            description="Try different keywords, expand your date range, or reset the active filters."
            action={
              <button type="button" onClick={clearAll} className="dt-btn-secondary">
                Reset Filters
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-8">
          {/* Diary Entries Results */}
          {visibleEntries.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                <BookText className="w-4 h-4 text-[#7C3AED]" />
                <span>Diary Entries ({data.counts.entries})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {visibleEntries.map((entry) => {
                  const locked = isPastCalendarDate(entry.date, todayDateStr);
                  return (
                    <article
                      key={entry.id}
                      onClick={() => setReaderEntry(entry)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setReaderEntry(entry)}
                      className="dt-card-hover p-5 cursor-pointer flex flex-col h-full text-left"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-[#94A3B8] tabular-nums">
                            {formatShortDate(entry.date)}
                            {locked && <Lock className="w-3 h-3 text-slate-400" />}
                          </span>
                          <CategoryBadge category={entry.category} size="xs" />
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(entry.id);
                          }}
                          aria-label="Toggle favourite"
                          className="p-1 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-500/10"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              entry.isFavorite
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                        </button>
                      </div>

                      <h3 className="text-[15px] font-semibold text-[#111827] dark:text-[#F8FAFC] line-clamp-2">
                        <HighlightText text={entry.title} query={debouncedQuery} />
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1.5 line-clamp-3 leading-relaxed flex-1">
                        <HighlightText text={getExcerpt(entry, 150)} query={debouncedQuery} />
                      </p>

                      {entry.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {entry.tags.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-slate-100 dark:bg-[#111827] px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-[#94A3B8]"
                            >
                              #<HighlightText text={tag} query={debouncedQuery} />
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#263247] flex items-center justify-between gap-2">
                        <MoodBadge mood={entry.mood} size="xs" />
                        {entry.photos?.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <ImageIcon className="w-3.5 h-3.5" />
                            {entry.photos.length}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Tasks Results */}
          {visibleTasks.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                <CheckSquare className="w-4 h-4 text-blue-500" />
                <span>Tasks ({data.counts.tasks})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {visibleTasks.map((task) => {
                  const statusMeta = getStatusMeta(task.status);
                  const prioMeta = getPriorityMeta(task.priority);
                  const overdue = isTaskOverdue(task, todayDateStr);
                  const locked = Boolean(
                    task.dueDate && isPastCalendarDate(task.dueDate, todayDateStr)
                  );
                  return (
                    <Link
                      key={task.id}
                      to={task.dueDate ? `/calendar?date=${task.dueDate}` : '/tasks'}
                      className="dt-card-hover p-4 flex flex-col gap-2.5 text-left"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-1.5 min-w-0">
                          <span className="truncate">
                            <HighlightText text={task.title} query={debouncedQuery} />
                          </span>
                          {locked && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                        </h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                            overdue
                              ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                              : statusMeta.badge
                          }`}
                        >
                          {overdue ? 'Overdue' : statusMeta.label}
                        </span>
                      </div>
                      {task.description && (
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8] line-clamp-2">
                          <HighlightText text={task.description} query={debouncedQuery} />
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        <CategoryBadge category={task.category} size="xs" />
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${prioMeta.badge}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${prioMeta.dot}`} />
                          {prioMeta.label}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-[#94A3B8] tabular-nums ml-auto">
                          <Calendar className="w-3 h-3" />
                          {task.dueDate ? formatShortDate(task.dueDate) : 'No due date'}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Pagination */}
          {((activeTab !== 'tasks' && data.pagination.hasMoreEntries) ||
            (activeTab !== 'entries' && data.pagination.hasMoreTasks)) && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="dt-btn-secondary"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading more...
                  </>
                ) : (
                  'Load More Results'
                )}
              </button>
            </div>
          )}
        </div>
      )}

      <EntryReaderModal
        entry={resolvedReaderEntry}
        open={Boolean(readerEntry)}
        onClose={() => setReaderEntry(null)}
        onToggleFavorite={toggleFavorite}
        onDelete={deleteEntry}
      />
    </div>
  );
}
