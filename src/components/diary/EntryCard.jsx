import { Star, Image as ImageIcon, ArrowUpRight } from 'lucide-react';
import { formatShortDate } from '../../lib/dateUtils';
import { getExcerpt } from '../../lib/sanitize';
import { CategoryBadge, MoodBadge } from './MoodBadge';

export function EntryCard({ entry, onOpen, onToggleFavorite, compact = false }) {
  return (
    <div
      onClick={() => onOpen?.(entry)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen?.(entry);
        }
      }}
      className="dt-card-hover p-5 cursor-pointer group flex flex-col h-full text-left"
    >
      <div className="flex items-start justify-between gap-3 mb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {formatShortDate(entry.date)}
          </span>
          {entry.status === 'draft' && (
            <span className="rounded-full bg-slate-100 dark:bg-navy-800 px-2 py-0.5 text-[11px] font-medium text-slate-500">
              Draft
            </span>
          )}
          <CategoryBadge category={entry.category} size="xs" />
        </div>
        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(entry.id);
            }}
            aria-label={entry.isFavorite ? 'Remove from favourites' : 'Mark as favourite'}
            className="p-1 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-900/20 transition"
          >
            <Star
              className={`w-4 h-4 transition ${
                entry.isFavorite
                  ? 'fill-amber-400 text-amber-400'
                  : 'text-slate-300 dark:text-slate-600 group-hover:text-slate-400'
              }`}
            />
          </button>
        )}
      </div>

      <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white group-hover:text-brand-700 dark:group-hover:text-brand-300 transition line-clamp-2">
        {entry.title || 'Untitled Entry'}
      </h3>

      {!compact && (
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed flex-1">
          {getExcerpt(entry, 135)}
        </p>
      )}

      {!compact && entry.photos?.length > 0 && (
        <div className="mt-3 rounded-xl overflow-hidden border border-slate-100 dark:border-slate-800 h-28 bg-lavender-50 dark:bg-navy-900">
          <img
            src={entry.photos[0].url}
            alt={entry.photos[0].caption || entry.title}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MoodBadge mood={entry.mood} size="xs" />
          {entry.photos?.length > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <ImageIcon className="w-3.5 h-3.5" />
              {entry.photos.length}
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 dark:text-brand-400 opacity-80 group-hover:opacity-100 transition">
          Read
          <ArrowUpRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </div>
  );
}
