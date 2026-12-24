import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { formatRelativeTime } from '../../lib/dateUtils';
import { formatINR } from '../../lib/financeConstants';

export function AutoSyncPanel({ syncStatus, onToggle, onRefresh, refreshing = false }) {
  const [expanded, setExpanded] = useState(false);

  const enabled = Boolean(syncStatus?.enabled);
  const autoCategorize = Boolean(syncStatus?.autoCategorize ?? true);
  const hasSynced = Boolean(syncStatus?.lastSyncAt);
  const totals = syncStatus?.totals || { refunds: 0, cashback: 0, selfTransfers: 0 };

  const statusPill = !enabled
    ? {
        label: 'Paused',
        cls: 'bg-slate-200/70 text-slate-600 dark:bg-[#1E293B] dark:text-[#94A3B8]',
        dot: 'bg-slate-400',
      }
    : hasSynced
    ? {
        label: 'Connected',
        cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
        dot: 'bg-emerald-500',
      }
    : {
        label: 'Ready to Pair',
        cls: 'bg-[#F5F3FF] text-[#6D28D9] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]',
        dot: 'bg-[#7C3AED]',
      };

  return (
    <section className="dt-card overflow-hidden">
      <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                UPI Auto Sync · super.money
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusPill.cls}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusPill.dot}`} />
                {statusPill.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {hasSynced
                ? `Last synced ${formatRelativeTime(syncStatus.lastSyncAt)}${
                    syncStatus.deviceName ? ` from ${syncStatus.deviceName}` : ''
                  } · ${syncStatus.autoTransactionCount || 0} auto-synced`
                : 'Install the DayTrace Android companion app (android-app/) to automatically capture successful super.money UPI payments.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Enable / Disable Auto Sync */}
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-200">
            <span>Auto Sync</span>
            <span className="relative inline-flex items-center">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => onToggle?.({ enabled: e.target.checked })}
                className="sr-only peer"
              />
              <span className="w-9 h-5 bg-slate-200 dark:bg-[#1E293B] rounded-full peer peer-checked:bg-[#7C3AED] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
            </span>
          </label>

          {/* Auto-categorize Toggle */}
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-200">
            <Sparkles className="w-3.5 h-3.5 text-[#7C3AED]" />
            <span>Auto-categorize</span>
            <span className="relative inline-flex items-center">
              <input
                type="checkbox"
                checked={autoCategorize}
                onChange={(e) => onToggle?.({ autoCategorize: e.target.checked })}
                className="sr-only peer"
              />
              <span className="w-9 h-5 bg-slate-200 dark:bg-[#1E293B] rounded-full peer peer-checked:bg-[#7C3AED] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
            </span>
          </label>

          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#263247] bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#7C3AED]/50 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#7C3AED] transition"
            aria-label="Toggle Auto Sync details"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Separate Tracking Strip: Refunds, Cashback & Self-Transfers */}
      <div className="px-5 py-2.5 border-t border-slate-100 dark:border-[#263247] bg-slate-50/70 dark:bg-[#101828]/70 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px]">
        <span className="font-semibold text-slate-500 dark:text-[#94A3B8]">
          Tracked separately from Income/Expenses:
        </span>
        <span className="tabular-nums text-sky-700 dark:text-sky-300 font-medium">
          Refunds: <strong>{formatINR(totals.refunds || 0)}</strong>
        </span>
        <span className="tabular-nums text-purple-700 dark:text-purple-300 font-medium">
          Cashback: <strong>{formatINR(totals.cashback || 0)}</strong>
        </span>
        <span className="tabular-nums text-slate-600 dark:text-slate-300 font-medium">
          Self-Transfers: <strong>{formatINR(totals.selfTransfers || 0)}</strong>
        </span>
      </div>

      {expanded && (
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-[#263247] text-xs text-slate-600 dark:text-[#94A3B8] space-y-2">
          <div className="flex items-start gap-2 text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Strict Privacy:</strong> The companion app listens <strong>only</strong> to verified{' '}
              <code className="font-mono text-[11px] px-1 py-0.5 rounded bg-slate-100 dark:bg-[#111827]">
                money.super.payments
              </code>{' '}
              notifications locally on your Android phone. OTPs, UPI PINs, passwords, bank account
              numbers, and unrelated notifications are never collected or uploaded.
            </span>
          </div>
          <p>
            Failed and pending payments are ignored automatically. Offline transactions are stored
            in AES-256 encrypted storage on your device and retried once internet returns. Manual
            entry remains available anytime.
          </p>
        </div>
      )}
    </section>
  );
}
