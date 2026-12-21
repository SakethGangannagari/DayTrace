import { UploadCloud, X, Loader2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function LocalImportBanner() {
  const {
    preservedLocal,
    importPromptDismissed,
    importingLocal,
    importLocalData,
    dismissLocalImport,
  } = useApp();

  if (!preservedLocal?.hasData || importPromptDismissed) return null;

  const entryCount = preservedLocal.entries.length;
  const taskCount = preservedLocal.tasks.length;

  return (
    <div className="dt-card p-4 sm:p-5 border-brand-200 dark:border-brand-800/60 bg-brand-50/60 dark:bg-brand-900/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0 mt-0.5">
          <UploadCloud className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Local entries found on this device
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
            We preserved {entryCount} {entryCount === 1 ? 'diary entry' : 'diary entries'}
            {taskCount > 0 ? ` and ${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}` : ''} you
            created locally. Would you like to import them into your private MySQL account?
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={importLocalData}
          disabled={importingLocal}
          className="dt-btn-primary py-2 text-xs"
        >
          {importingLocal ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Importing...
            </>
          ) : (
            'Import to Account'
          )}
        </button>
        <button
          type="button"
          onClick={dismissLocalImport}
          aria-label="Dismiss import prompt"
          className="p-2 rounded-xl text-slate-500 hover:bg-white/80 dark:hover:bg-navy-800 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
