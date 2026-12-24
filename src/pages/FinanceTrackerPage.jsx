import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  IndianRupee,
  Loader2,
  Lock,
  Minus,
  PiggyBank,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  formatINR,
} from '../lib/financeConstants';
import {
  createFinanceTransactionApi,
  deleteFinanceTransactionApi,
  fetchFinanceChartsApi,
  fetchFinanceOverviewApi,
  fetchFinanceSyncStatusApi,
  fetchFinanceTransactionsApi,
  updateFinanceSyncSettingsApi,
  updateFinanceTransactionApi,
} from '../lib/apiService';
import {
  addDays,
  formatDisplayDate,
  formatShortDate,
  getDaysInMonth,
  isPastCalendarDate,
  parseDateStr,
  toDateStr,
} from '../lib/dateUtils';
import { format24To12 } from '../lib/timeUtils';
import { CustomDatePicker } from '../components/ui/CustomDatePicker';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { TransactionModal } from '../components/finance/TransactionModal';
import { FinanceCalendarPopover } from '../components/finance/FinanceCalendarPopover';
import { FinanceCharts } from '../components/finance/FinanceCharts';
import { AutoSyncPanel } from '../components/finance/AutoSyncPanel';

const DATE_MODES = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'year', label: 'This Year' },
  { id: 'date', label: 'Select Date' },
  { id: 'range', label: 'Custom Date Range' },
];

const PAGE_LIMIT = 15;

function getWeekBoundsMonSun(dateStr) {
  const p = parseDateStr(dateStr);
  if (!p) return { start: dateStr, end: dateStr };
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0));
  const jsDay = dt.getUTCDay();
  const diffFromMon = jsDay === 0 ? -6 : 1 - jsDay;
  const start = addDays(dateStr, diffFromMon);
  return { start, end: addDays(start, 6) };
}

function getMonthBounds(dateStr) {
  const p = parseDateStr(dateStr);
  if (!p) return { start: dateStr, end: dateStr };
  const last = getDaysInMonth(p.year, p.month);
  return {
    start: toDateStr(p.year, p.month, 1),
    end: toDateStr(p.year, p.month, last),
  };
}

function shiftMonthAnchor(dateStr, deltaMonths) {
  const p = parseDateStr(dateStr);
  if (!p) return dateStr;
  const dt = new Date(Date.UTC(p.year, p.month - 1 + deltaMonths, 15));
  return toDateStr(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1);
}

function shiftYearAnchor(dateStr, deltaYears) {
  const p = parseDateStr(dateStr);
  if (!p) return dateStr;
  return toDateStr(p.year + deltaYears, 1, 1);
}

function getStatusMeta(status) {
  if (status === 'profit') {
    return {
      label: 'PROFIT',
      badge:
        'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
      text: 'text-emerald-600 dark:text-emerald-400',
      Icon: TrendingUp,
    };
  }
  if (status === 'loss') {
    return {
      label: 'LOSS',
      badge:
        'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
      text: 'text-rose-600 dark:text-rose-400',
      Icon: TrendingDown,
    };
  }
  return {
    label: 'BREAK EVEN',
    badge:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#1E293B] dark:text-[#94A3B8] dark:border-[#334155]',
    text: 'text-slate-600 dark:text-[#CBD5E1]',
    Icon: Minus,
  };
}

function PeriodProfitCard({ title, rangeHint, data }) {
  const meta = getStatusMeta(data?.status);
  const Icon = meta.Icon;
  const cmp = data?.comparison;

  return (
    <div className="dt-card p-5 flex flex-col justify-between gap-3.5 hover:border-[#7C3AED]/40 transition">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
            {title}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-[#64748B] mt-0.5">{rangeHint}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide shrink-0 ${meta.badge}`}
        >
          <Icon className="w-3 h-3" />
          {meta.label}
        </span>
      </div>

      <div>
        <div className={`text-xl font-bold tabular-nums tracking-tight ${meta.text}`}>
          {data?.netBalance > 0 ? '+' : ''}
          {formatINR(data?.netBalance || 0)}
        </div>
        <div className="text-[11px] mt-1 min-h-[16px]">
          {cmp ? (
            <span
              className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                Number(cmp.netDelta) > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : Number(cmp.netDelta) < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              {Number(cmp.netDelta) > 0 ? '▲' : Number(cmp.netDelta) < 0 ? '▼' : '•'}
              {Number(cmp.netDelta) > 0 ? '+' : ''}
              {formatINR(cmp.netDelta || 0)}
              {cmp.percentChange !== null &&
                cmp.percentChange !== undefined &&
                Number.isFinite(Number(cmp.percentChange)) && (
                  <span className="opacity-80">
                    ({Number(cmp.percentChange) > 0 ? '+' : ''}
                    {Number(cmp.percentChange)}%)
                  </span>
                )}
              <span className="text-slate-400 dark:text-[#64748B] font-normal">vs prev</span>
            </span>
          ) : (
            <span className="text-slate-400 dark:text-[#64748B]">No previous period data</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 dark:border-[#263247] text-xs">
        <div>
          <span className="text-[11px] text-slate-400 dark:text-[#64748B] block">Income</span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatINR(data?.totalIncome || 0)}
          </span>
        </div>
        <div className="text-right">
          <span className="text-[11px] text-slate-400 dark:text-[#64748B] block">Expenses</span>
          <span className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
            {formatINR(data?.totalExpenses || 0)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function FinanceTrackerPage() {
  const { todayDateStr, addToast } = useApp();

  // Date filter state
  const [dateMode, setDateMode] = useState('month');
  const [anchorDate, setAnchorDate] = useState(todayDateStr);
  const [customFrom, setCustomFrom] = useState(getMonthBounds(todayDateStr).start);
  const [customTo, setCustomTo] = useState(todayDateStr);
  const [customRangeValid, setCustomRangeValid] = useState({ from: true, to: true });
  const [calendarOpen, setCalendarOpen] = useState(false);
  const selectDateBtnRef = useRef(null);

  // History filters & pagination
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);

  // Data state
  const [overview, setOverview] = useState(null);
  const [charts, setCharts] = useState(null);
  const [syncStatus, setSyncStatus] = useState(null);
  const [syncRefreshing, setSyncRefreshing] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const [error, setError] = useState('');

  // Modal state
  const [modalState, setModalState] = useState({
    open: false,
    type: 'expense',
    transaction: null,
    key: 0,
  });
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Keep anchor synced when app boots/changes date only if user hasn't moved off
  useEffect(() => {
    setAnchorDate((prev) => prev || todayDateStr);
  }, [todayDateStr]);

  // Debounce reason search
  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(id);
  }, [searchInput]);

  // Compute active date range from mode + anchor
  const activeRange = useMemo(() => {
    if (dateMode === 'today') {
      return {
        from: todayDateStr,
        to: todayDateStr,
        year: Number(todayDateStr.slice(0, 4)),
        label: formatDisplayDate(todayDateStr),
      };
    }
    if (dateMode === 'date') {
      return {
        from: anchorDate,
        to: anchorDate,
        year: Number(anchorDate.slice(0, 4)),
        label: formatDisplayDate(anchorDate),
      };
    }
    if (dateMode === 'week') {
      const b = getWeekBoundsMonSun(anchorDate);
      return {
        from: b.start,
        to: b.end,
        year: Number(b.start.slice(0, 4)),
        label: `${formatDisplayDate(b.start, { day: 'numeric', month: 'short' })} – ${formatDisplayDate(
          b.end,
          { day: 'numeric', month: 'short', year: 'numeric' }
        )}`,
      };
    }
    if (dateMode === 'month') {
      const b = getMonthBounds(anchorDate);
      return {
        from: b.start,
        to: b.end,
        year: Number(anchorDate.slice(0, 4)),
        label: formatDisplayDate(anchorDate, { month: 'long', year: 'numeric' }),
      };
    }
    if (dateMode === 'year') {
      const y = Number(anchorDate.slice(0, 4));
      return {
        from: `${y}-01-01`,
        to: `${y}-12-31`,
        year: y,
        label: String(y),
      };
    }
    // custom range
    const f = customFrom || todayDateStr;
    const t = customTo || todayDateStr;
    const fromIso = f <= t ? f : t;
    const toIso = f <= t ? t : f;
    return {
      from: fromIso,
      to: toIso,
      year: Number(toIso.slice(0, 4)),
      label: `${formatShortDate(fromIso)} – ${formatShortDate(toIso)}`,
    };
  }, [dateMode, anchorDate, customFrom, customTo, todayDateStr]);

  const isViewingPastOnly = activeRange.to < todayDateStr;
  const defaultNewTxDate =
    dateMode === 'date' && !isPastCalendarDate(anchorDate, todayDateStr)
      ? anchorDate
      : todayDateStr;

  const customRangeInvalid =
    dateMode === 'range' &&
    (!customRangeValid.from ||
      !customRangeValid.to ||
      !customFrom ||
      !customTo ||
      customFrom > customTo);

  // Fetch summaries + charts (Auto Sync status fetched independently so failures never block Finance Tracker)
  const loadAnalytics = useCallback(async () => {
    if (customRangeInvalid) return;
    const [ovData, chData] = await Promise.all([
      fetchFinanceOverviewApi({ from: activeRange.from, to: activeRange.to }),
      fetchFinanceChartsApi({
        from: activeRange.from,
        to: activeRange.to,
        year: activeRange.year,
      }),
    ]);
    setOverview(ovData || null);
    setCharts(chData || null);
    fetchFinanceSyncStatusApi()
      .then((syncData) => {
        if (syncData) setSyncStatus(syncData);
      })
      .catch(() => {
        // Android Auto Sync unavailable — keep Finance Tracker working independently
      });
  }, [activeRange.from, activeRange.to, activeRange.year, customRangeInvalid]);

  // Fetch paginated transaction history
  const loadTransactions = useCallback(async () => {
    if (customRangeInvalid) return;
    const data = await fetchFinanceTransactionsApi({
      from: activeRange.from,
      to: activeRange.to,
      type: typeFilter,
      source: sourceFilter,
      category: categoryFilter,
      paymentMethod: paymentFilter,
      q: debouncedQuery,
      sort: sortBy,
      page,
      limit: PAGE_LIMIT,
    });
    setTransactions(Array.isArray(data?.transactions) ? data.transactions : []);
    setPagination(
      data?.pagination || { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 }
    );
  }, [
    activeRange.from,
    activeRange.to,
    typeFilter,
    sourceFilter,
    categoryFilter,
    paymentFilter,
    debouncedQuery,
    sortBy,
    page,
    customRangeInvalid,
  ]);

  const refreshAll = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      await Promise.all([loadAnalytics(), loadTransactions()]);
    } catch (err) {
      setError(err?.message || 'Could not load finance data from MySQL.');
    } finally {
      setLoading(false);
    }
  }, [loadAnalytics, loadTransactions]);

  // Initial + active range reload
  useEffect(() => {
    if (customRangeInvalid) return;
    let cancelled = false;
    setError('');
    setLoading(true);
    Promise.all([loadAnalytics()])
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Could not load financial summaries.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadAnalytics, customRangeInvalid]);

  // Transaction table reload (runs on filter/page/range changes)
  useEffect(() => {
    if (customRangeInvalid) return;
    let cancelled = false;
    setTableLoading(true);
    loadTransactions()
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Could not load transaction history.');
      })
      .finally(() => {
        if (!cancelled) setTableLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadTransactions, customRangeInvalid]);

  // Period navigation arrows
  const shiftPeriod = (delta) => {
    if (dateMode === 'today') {
      setDateMode('date');
      setAnchorDate(addDays(todayDateStr, delta));
    } else if (dateMode === 'date') {
      setAnchorDate((prev) => addDays(prev, delta));
    } else if (dateMode === 'week') {
      setAnchorDate((prev) => addDays(prev, delta * 7));
    } else if (dateMode === 'month') {
      setAnchorDate((prev) => shiftMonthAnchor(prev, delta));
    } else if (dateMode === 'year') {
      setAnchorDate((prev) => shiftYearAnchor(prev, delta));
    }
    setPage(1);
  };

  const handleModeClick = (modeId) => {
    if (modeId === 'date') {
      setDateMode('date');
      setCalendarOpen((prev) => (dateMode === 'date' ? !prev : true));
      setPage(1);
      return;
    }
    setCalendarOpen(false);
    setDateMode(modeId);
    if (modeId === 'today') setAnchorDate(todayDateStr);
    if (modeId === 'range' && (!customFrom || !customTo)) {
      const mb = getMonthBounds(todayDateStr);
      setCustomFrom(mb.start);
      setCustomTo(todayDateStr);
    }
    setPage(1);
  };

  const openAddModal = (type) => {
    setModalState((prev) => ({
      open: true,
      type,
      transaction: null,
      key: prev.key + 1,
    }));
  };

  const openEditModal = (tx) => {
    setModalState((prev) => ({
      open: true,
      type: tx.transactionType,
      transaction: tx,
      key: prev.key + 1,
    }));
  };

  const handleSaveTransaction = async (payload) => {
    if (modalState.transaction) {
      await updateFinanceTransactionApi(modalState.transaction.id, payload);
      addToast('Transaction updated.', 'success');
    } else {
      await createFinanceTransactionApi(payload);
      addToast(
        payload.transactionType === 'income'
          ? `Income of ${formatINR(payload.amount)} recorded.`
          : `Expense of ${formatINR(payload.amount)} recorded.`,
        'success'
      );
    }
    setPage(1);
    await refreshAll();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteFinanceTransactionApi(deleteTarget.id);
      addToast('Transaction deleted.', 'success');
      await refreshAll();
    } catch (err) {
      addToast(err?.message || 'Failed to delete transaction.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const resetHistoryFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setTypeFilter('all');
    setSourceFilter('all');
    setCategoryFilter('all');
    setPaymentFilter('all');
    setSortBy('newest');
    setPage(1);
  };

  const hasExtraFilters =
    Boolean(debouncedQuery) ||
    typeFilter !== 'all' ||
    sourceFilter !== 'all' ||
    categoryFilter !== 'all' ||
    paymentFilter !== 'all' ||
    sortBy !== 'newest';

  const handleToggleAutoSync = async (updates) => {
    try {
      const updated = await updateFinanceSyncSettingsApi(updates);
      setSyncStatus((prev) => ({ ...(prev || {}), ...updated }));
      if (updates.enabled !== undefined) {
        addToast(
          updates.enabled ? 'UPI Auto Sync enabled.' : 'UPI Auto Sync paused.',
          'info'
        );
      } else if (updates.autoCategorize !== undefined) {
        addToast(
          updates.autoCategorize
            ? 'Automatic merchant categorization enabled.'
            : 'Automatic categorization paused.',
          'info'
        );
      }
    } catch (err) {
      addToast(err?.message || 'Could not update Auto Sync settings.', 'error');
    }
  };

  const handleRefreshSync = async () => {
    setSyncRefreshing(true);
    try {
      await refreshAll();
      addToast('Finance data refreshed.', 'info');
    } finally {
      setSyncRefreshing(false);
    }
  };

  const active = overview?.active || {
    totalIncome: 0,
    totalExpenses: 0,
    netBalance: 0,
    savingsRate: null,
    status: 'break_even',
    transactionCount: 0,
  };
  const netMeta = getStatusMeta(active.status);
  const periods = overview?.periods;

  const safeToday = todayDateStr || '2026-01-01';
  const todayHint = formatShortDate(safeToday);
  const weekBounds = getWeekBoundsMonSun(safeToday);
  const weekHint = `${formatDisplayDate(weekBounds.start, { day: 'numeric', month: 'short' })} – ${formatDisplayDate(
    weekBounds.end,
    { day: 'numeric', month: 'short' }
  )}`;
  const monthHint = formatDisplayDate(safeToday, { month: 'long', year: 'numeric' });
  const yearHint = safeToday.slice(0, 4);

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#A78BFA] flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#111827] dark:text-[#F8FAFC] tracking-tight">
                Finance Tracker
              </h1>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Cash-flow profit/loss (not formal accounting profit) · Future-dated records excluded until due · Asia/Kolkata
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => openAddModal('income')}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm px-4 py-2.5 shadow-sm transition active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            Add Income
          </button>
          <button
            type="button"
            onClick={() => openAddModal('expense')}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm px-4 py-2.5 shadow-sm transition active:scale-[0.98]"
          >
            <Minus className="w-4 h-4" />
            Add Expense
          </button>
        </div>
      </div>

      {/* UPI Auto Sync (super.money Android Companion App) */}
      <AutoSyncPanel
        syncStatus={syncStatus}
        onToggle={handleToggleAutoSync}
        onRefresh={handleRefreshSync}
        refreshing={syncRefreshing}
      />

      {/* Horizontal Date Filter Navigation */}
      <div className="dt-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {DATE_MODES.map((m) => {
              const isActive = dateMode === m.id;
              return (
                <button
                  key={m.id}
                  ref={m.id === 'date' ? selectDateBtnRef : undefined}
                  type="button"
                  onClick={() => handleModeClick(m.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-[#7C3AED] text-white shadow-sm'
                      : 'bg-slate-100/80 dark:bg-[#111827] text-slate-600 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white border border-transparent hover:border-slate-200 dark:hover:border-[#263247]'
                  }`}
                >
                  {m.id === 'date' && <CalendarIcon className="w-3.5 h-3.5" />}
                  {m.label}
                </button>
              );
            })}
          </div>

          {dateMode !== 'range' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Previous period"
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#263247] bg-white dark:bg-[#111827] text-slate-600 dark:text-[#94A3B8] hover:text-[#7C3AED] hover:border-[#7C3AED]/40 flex items-center justify-center transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="min-w-[160px] text-center text-xs font-semibold text-[#111827] dark:text-[#F8FAFC] px-2">
                {activeRange.label}
              </span>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Next period"
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#263247] bg-white dark:bg-[#111827] text-slate-600 dark:text-[#94A3B8] hover:text-[#7C3AED] hover:border-[#7C3AED]/40 flex items-center justify-center transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Custom Date Range Inputs */}
        {dateMode === 'range' && (
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 pt-3 border-t border-slate-100 dark:border-[#263247]">
            <div className="w-full sm:w-52">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] mb-1">
                From Date
              </label>
              <CustomDatePicker
                value={customFrom}
                todayDateStr={todayDateStr}
                allowClear={false}
                ariaLabel="From Date"
                onChange={(iso) => {
                  setCustomFrom(iso);
                  setPage(1);
                }}
                onValidationChange={(st) =>
                  setCustomRangeValid((prev) => ({ ...prev, from: st.valid }))
                }
              />
            </div>
            <div className="w-full sm:w-52">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] mb-1">
                To Date
              </label>
              <CustomDatePicker
                value={customTo}
                todayDateStr={todayDateStr}
                allowClear={false}
                ariaLabel="To Date"
                onChange={(iso) => {
                  setCustomTo(iso);
                  setPage(1);
                }}
                onValidationChange={(st) =>
                  setCustomRangeValid((prev) => ({ ...prev, to: st.valid }))
                }
              />
            </div>
            {customFrom && customTo && customFrom > customTo && (
              <p className="text-xs text-rose-600 dark:text-rose-400 pb-2">
                From Date must be on or before To Date.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Mini Calendar Popover */}
      <FinanceCalendarPopover
        open={calendarOpen}
        anchorRef={selectDateBtnRef}
        onClose={() => setCalendarOpen(false)}
        selectedDate={anchorDate}
        todayDateStr={todayDateStr}
        onSelectDate={(iso) => {
          setAnchorDate(iso);
          setDateMode('date');
          setPage(1);
        }}
      />

      {/* Historical Read-Only Notice */}
      {isViewingPastOnly && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-[#263247] bg-slate-100/90 dark:bg-[#111827] px-3.5 py-2.5 text-xs font-medium text-slate-600 dark:text-[#94A3B8]"
        >
          <Lock className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-[#64748B]" />
          <span>
            Historical period is read-only. You can view past financial reports and transactions, while creating, editing, or deleting past records is locked.
          </span>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-[#151F32] border border-rose-200 dark:border-rose-800 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* 4 Interactive KPI Cards (Active Period) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Total Income */}
        <button
          type="button"
          onClick={() => {
            setTypeFilter((prev) => (prev === 'income' ? 'all' : 'income'));
            setPage(1);
          }}
          className={`dt-card p-5 text-left transition hover:border-emerald-400/60 ${
            typeFilter === 'income' ? 'ring-2 ring-emerald-500/40 border-emerald-400/60' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
              Total Income
            </span>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ArrowDownLeft className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-3">
            {loading && !overview ? '—' : formatINR(active.totalIncome)}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-[#64748B] mt-1">
            {activeRange.label}
          </p>
        </button>

        {/* Total Expenses */}
        <button
          type="button"
          onClick={() => {
            setTypeFilter((prev) => (prev === 'expense' ? 'all' : 'expense'));
            setPage(1);
          }}
          className={`dt-card p-5 text-left transition hover:border-rose-400/60 ${
            typeFilter === 'expense' ? 'ring-2 ring-rose-500/40 border-rose-400/60' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
              Total Expenses
            </span>
            <span className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-3">
            {loading && !overview ? '—' : formatINR(active.totalExpenses)}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-[#64748B] mt-1">
            {activeRange.label}
          </p>
        </button>

        {/* Net Balance (Cash-flow P/L) */}
        <button
          type="button"
          onClick={() => {
            setTypeFilter('all');
            setPage(1);
          }}
          className="dt-card p-5 text-left transition hover:border-[#7C3AED]/50"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
              Net Balance
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${netMeta.badge}`}
            >
              <netMeta.Icon className="w-3 h-3" />
              {netMeta.label}
            </span>
          </div>
          <div className={`text-2xl font-bold tabular-nums mt-3 ${netMeta.text}`}>
            {loading && !overview
              ? '—'
              : `${active.netBalance > 0 ? '+' : ''}${formatINR(active.netBalance)}`}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-[#64748B] mt-1">
            Cash-flow profit/loss · {active.transactionCount}{' '}
            {active.transactionCount === 1 ? 'record' : 'records'}
          </p>
        </button>

        {/* Savings Rate */}
        <div className="dt-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
              Savings Rate
            </span>
            <span className="w-9 h-9 rounded-xl bg-[#F5F3FF] dark:bg-[#7C3AED]/20 text-[#7C3AED] dark:text-[#C4B5FD] flex items-center justify-center">
              <PiggyBank className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-[#7C3AED] dark:text-[#A78BFA] tabular-nums mt-3">
            {loading && !overview
              ? '—'
              : active.savingsRate === null ||
                active.savingsRate === undefined ||
                !Number.isFinite(Number(active.savingsRate))
              ? 'N/A'
              : `${Number(active.savingsRate).toFixed(1)}%`}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-[#64748B] mt-1">
            {active.savingsRate === null ||
            active.savingsRate === undefined ||
            !Number.isFinite(Number(active.savingsRate))
              ? 'No income recorded in this period'
              : '((Income − Expenses) / Income) × 100'}
          </p>
        </div>
      </div>

      {/* Period-wise Profit & Loss (Always visible 4 cards) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#111827] dark:text-[#F8FAFC]">
              Financial Performance
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Cash-flow profit & loss across Today, This Week (Mon–Sun), This Month, and This Year
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <PeriodProfitCard
            title="Today's Profit/Loss"
            rangeHint={todayHint}
            data={periods?.today}
          />
          <PeriodProfitCard
            title="This Week's Profit/Loss"
            rangeHint={weekHint}
            data={periods?.week}
          />
          <PeriodProfitCard
            title="This Month's Profit/Loss"
            rangeHint={monthHint}
            data={periods?.month}
          />
          <PeriodProfitCard
            title="This Year's Profit/Loss"
            rangeHint={yearHint}
            data={periods?.year}
          />
        </div>
      </section>

      {/* 5 Recharts Financial Visualizations */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-[#111827] dark:text-[#F8FAFC]">
            Financial Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
            Live charts generated from your MySQL financial records
          </p>
        </div>
        <FinanceCharts charts={charts} />
      </section>

      {/* Transaction History Table */}
      <section className="dt-card overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-[#263247] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#111827] dark:text-[#F8FAFC]">
                Transaction History
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                {pagination.total} {pagination.total === 1 ? 'transaction' : 'transactions'} matching {activeRange.label}
              </p>
            </div>
            {hasExtraFilters && (
              <button
                type="button"
                onClick={resetHistoryFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263247] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-[#94A3B8] hover:text-[#7C3AED] hover:border-[#7C3AED]/40 self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative lg:col-span-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search reason..."
                aria-label="Search transaction reason"
                className="dt-input pl-9 py-2 text-xs"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by transaction type"
              className="dt-input py-2 text-xs"
            >
              <option value="all">All Types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="dt-input py-2 text-xs"
            >
              <option value="all">All Categories</option>
              <optgroup label="Income Categories">
                {INCOME_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </optgroup>
              <optgroup label="Expense Categories">
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </optgroup>
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by payment method"
              className="dt-input py-2 text-xs"
            >
              <option value="all">All Payment Methods</option>
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>{pm}</option>
              ))}
            </select>

            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by source"
              className="dt-input py-2 text-xs"
            >
              <option value="all">All Sources</option>
              <option value="manual">Manual</option>
              <option value="super_money_android">Auto (super.money)</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              aria-label="Sort transactions"
              className="dt-input py-2 text-xs"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="amount_desc">Amount: High to Low</option>
              <option value="amount_asc">Amount: Low to High</option>
            </select>
          </div>
        </div>

        {/* Table Body */}
        {tableLoading && transactions.length === 0 ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500 dark:text-[#94A3B8] gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#7C3AED]" />
            Loading transactions...
          </div>
        ) : transactions.length === 0 ? (
          <EmptyState
            icon={IndianRupee}
            title="No transactions found"
            description={
              hasExtraFilters
                ? 'Try clearing or adjusting your search and filters.'
                : `No income or expense records for ${activeRange.label}.`
            }
            action={
              <div className="flex items-center gap-2">
                {hasExtraFilters ? (
                  <button type="button" onClick={resetHistoryFilters} className="dt-btn-secondary">
                    Reset Filters
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openAddModal('income')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3.5 py-2 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Income
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddModal('expense')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3.5 py-2 transition"
                    >
                      <Minus className="w-3.5 h-3.5" />
                      Add Expense
                    </button>
                  </>
                )}
              </div>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-[#263247] bg-slate-50/70 dark:bg-[#111827]/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94A3B8]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Time</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Reason</th>
                  <th className="py-3 px-3">Payment</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#263247]/70 text-sm">
                {transactions.map((tx) => {
                  const isIncome = tx.transactionType === 'income';
                  const isPast = isPastCalendarDate(tx.transactionDate, todayDateStr);
                  const isFuture = tx.transactionDate > todayDateStr;
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-[#1E293B]/40 transition"
                    >
                      <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-[#111827] dark:text-[#E2E8F0] tabular-nums">
                        {formatShortDate(tx.transactionDate)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
                        {tx.transactionTime ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 opacity-60" />
                            {format24To12(tx.transactionTime)}
                          </span>
                        ) : (
                          <span className="opacity-50">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isIncome
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                          }`}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3" />
                          )}
                          {isIncome ? 'Income' : 'Expense'}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-700 dark:text-slate-300">
                        {tx.category}
                      </td>
                      <td className="py-3 px-3 min-w-[200px] max-w-[320px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
                            {tx.description}
                          </span>
                          {tx.isAutoSynced && (
                            <span
                              title="Auto-synced from super.money"
                              className="shrink-0 rounded-md bg-[#F5F3FF] text-[#6D28D9] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD] px-1.5 py-0.5 text-[10px] font-semibold"
                            >
                              Auto
                            </span>
                          )}
                          {tx.entryKind && tx.entryKind !== 'standard' && (
                            <span className="shrink-0 rounded-md bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50 px-1.5 py-0.5 text-[10px] font-semibold capitalize">
                              {tx.entryKind.replace('_', ' ')}
                            </span>
                          )}
                          {isFuture && (
                            <span
                              title="Excluded from actual cash-flow summaries until this date arrives"
                              className="shrink-0 rounded-md bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50 px-1.5 py-0.5 text-[10px] font-semibold"
                            >
                              Scheduled
                            </span>
                          )}
                        </div>
                        {tx.notes && (
                          <p className="text-[11px] text-slate-400 dark:text-[#64748B] truncate mt-0.5">
                            {tx.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex rounded-lg bg-slate-100 dark:bg-[#111827] border border-slate-200/70 dark:border-[#263247] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-[#CBD5E1]">
                          {tx.paymentMethod}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 whitespace-nowrap text-right text-xs font-bold tabular-nums ${
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        {isPast ? (
                          <span
                            title="Historical record locked (view only)"
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-[#64748B]"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            Locked
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(tx)}
                              aria-label="Edit transaction"
                              title="Edit transaction"
                              className="p-1.5 rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-[#7C3AED] hover:bg-[#F5F3FF] dark:hover:bg-[#7C3AED]/15 transition"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(tx)}
                              aria-label="Delete transaction"
                              title="Delete transaction"
                              className="p-1.5 rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 dark:border-[#263247] text-xs text-slate-500 dark:text-[#94A3B8]">
            <span>
              Page <strong className="text-[#111827] dark:text-white">{pagination.page}</strong> of{' '}
              <strong className="text-[#111827] dark:text-white">{pagination.totalPages}</strong> (
              {pagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="dt-btn-secondary py-1.5 px-3 text-xs disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="dt-btn-secondary py-1.5 px-3 text-xs disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Add / Edit Transaction Modal */}
      {modalState.open && (
        <TransactionModal
          key={modalState.key}
          open={modalState.open}
          onClose={() => setModalState((prev) => ({ ...prev, open: false, transaction: null }))}
          initialType={modalState.type}
          initialTransaction={modalState.transaction}
          defaultDate={defaultNewTxDate}
          todayDateStr={todayDateStr}
          onSave={handleSaveTransaction}
        />
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Transaction?"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.description}" (${formatINR(deleteTarget.amount)}) from your finance records? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Transaction"
        danger
      />
    </div>
  );
}
