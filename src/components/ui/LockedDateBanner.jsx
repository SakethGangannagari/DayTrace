import { Lock } from 'lucide-react';
import { LOCKED_DATE_MESSAGE } from '../../lib/dateUtils';

export function LockedDateBanner({ className = '' }) {
  return (
    <div
      role="status"
      className={`flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-[#263247] bg-slate-100/90 dark:bg-[#111827] px-3.5 py-2.5 text-xs font-medium text-slate-600 dark:text-[#94A3B8] ${className}`}
    >
      <Lock className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-[#64748B]" />
      <span>{LOCKED_DATE_MESSAGE}</span>
    </div>
  );
}
