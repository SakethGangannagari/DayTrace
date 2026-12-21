export function Logo({ dark = true, showTagline = false }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center shadow-sm shrink-0">
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <path
            d="M5 7h10M5 11.5h7.5M5 16h5"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="17" cy="15.5" r="4" fill="#EDE9FE" />
          <path
            d="M17 13.7v2l1.3.9"
            stroke="#5B21B6"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="min-w-0">
        <div
          className={`text-[17px] font-bold tracking-tight leading-none ${
            dark ? 'text-white' : 'text-slate-900 dark:text-white'
          }`}
        >
          DayTrace
        </div>
        {showTagline && (
          <div className="text-[10.5px] leading-tight text-slate-400 mt-1 truncate">
            Record Today. Remember Yesterday.
          </div>
        )}
      </div>
    </div>
  );
}
