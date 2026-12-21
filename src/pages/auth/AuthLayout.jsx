import { History, ShieldCheck, CalendarCheck2, AlertTriangle } from 'lucide-react';
import { Logo } from '../../components/layout/Logo';
import { useApp } from '../../context/AppContext';

export function AuthLayout({ title, subtitle, children }) {
  const { isFirebaseConfigured, missingFirebaseKeys } = useApp();

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-lavender-100 dark:bg-navy-950">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-navy-900 text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="relative z-10">
          <Logo dark showTagline />
        </div>

        <div className="relative z-10 space-y-6 my-auto">
          <h1 className="text-3xl font-bold tracking-tight leading-snug text-white">
            Record Today.<br />
            <span className="text-brand-300">Remember Yesterday.</span>
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed max-w-sm">
            A calm personal sanctuary for daily reflections, work tracking, and rediscovering
            memories from this exact day across past years.
          </p>

          <div className="space-y-4 pt-4">
            {[
              { icon: History, title: 'On This Day Memories', desc: 'Timezone-safe retrieval across years, including leap days.' },
              { icon: CalendarCheck2, title: 'Unified Work Tracker', desc: 'Track tasks alongside your daily journal reflections.' },
              { icon: ShieldCheck, title: 'Private MySQL Storage', desc: 'Secured by Firebase Auth tokens and strict per-user isolation.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-brand-600/20 border border-brand-500/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-brand-300" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-white">{item.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{item.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-500">
          Encrypted in transit · Strict per-user MySQL data isolation
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-4">
          <div className="lg:hidden mb-6 flex justify-center">
            <Logo dark={false} showTagline />
          </div>

          {!isFirebaseConfigured && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                Firebase configuration required
              </div>
              <p className="leading-relaxed text-amber-800 dark:text-amber-300">
                Add your Firebase Web App values to <code className="font-mono">.env.local</code> and
                restart <code className="font-mono">npm run dev</code>. Missing:{' '}
                <span className="font-mono">{missingFirebaseKeys.join(', ')}</span>
              </p>
            </div>
          )}

          <div className="dt-card p-7 sm:p-9">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {title}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 mb-6">{subtitle}</p>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
