import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();

  return (
    <div className="fixed bottom-5 right-5 z-[90] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          const isInfo = toast.type === 'info';
          const Icon = isError ? AlertCircle : isInfo ? Info : CheckCircle2;
          const iconColor = isError
            ? 'text-rose-500'
            : isInfo
            ? 'text-[#7C3AED]'
            : 'text-emerald-500';
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-white dark:bg-[#151F32] border border-slate-200/80 dark:border-[#263247] shadow-popover px-4 py-3 text-sm text-[#111827] dark:text-[#F8FAFC]"
            >
              <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
              <span className="flex-1 text-[13px]">{toast.message}</span>
              {toast.action?.label && toast.action?.onClick && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action.onClick();
                    dismissToast(toast.id);
                  }}
                  className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD] hover:underline shrink-0"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
