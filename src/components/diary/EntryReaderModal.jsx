import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Star,
  Pencil,
  Trash2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Lightbulb,
  Heart,
  ArrowRight,
  Tag,
  History,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { ConfirmModal } from '../ui/ConfirmModal';
import { LockedDateBanner } from '../ui/LockedDateBanner';
import { CategoryBadge, MoodBadge } from './MoodBadge';
import { formatDisplayDate, isPastCalendarDate } from '../../lib/dateUtils';
import { countWords, sanitizeHtml } from '../../lib/sanitize';
import { useApp } from '../../context/AppContext';

export function EntryReaderModal({ entry, open, onClose, onToggleFavorite, onDelete }) {
  const navigate = useNavigate();
  const { todayDateStr } = useApp();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!entry) return null;

  const isLocked = isPastCalendarDate(entry.date, todayDateStr);

  const safeHtml = sanitizeHtml(entry.contentHtml || '');
  const words = countWords(entry);

  const rawPersonal = entry.personalExperiences || '';
  const gMarker = '\n\n[Gratitude]\n';
  const gIdx = rawPersonal.indexOf(gMarker);
  const personalClean = gIdx === -1 ? rawPersonal : rawPersonal.slice(0, gIdx);
  const gratitudeClean = gIdx === -1 ? '' : rawPersonal.slice(gIdx + gMarker.length);
  const personalOnly =
    personalClean.startsWith('[Gratitude]\n') ? '' : personalClean;
  const gratitudeValue =
    gratitudeClean ||
    (personalClean.startsWith('[Gratitude]\n')
      ? personalClean.slice('[Gratitude]\n'.length)
      : '');

  const structuredBlocks = [
    { label: 'Work Completed', value: entry.workCompleted, icon: CheckCircle2, color: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Pending Work', value: entry.pendingWork, icon: Clock, color: 'text-amber-600 dark:text-amber-400' },
    { label: "Today's Learning", value: entry.learnedToday, icon: Lightbulb, color: 'text-brand-600 dark:text-brand-400' },
    { label: 'Personal Experiences', value: personalOnly, icon: Heart, color: 'text-rose-500 dark:text-rose-400' },
    { label: "Tomorrow's Plan", value: entry.tomorrowPlan, icon: ArrowRight, color: 'text-sky-600 dark:text-sky-400' },
    { label: 'Gratitude', value: gratitudeValue, icon: Heart, color: 'text-teal-600 dark:text-teal-400' },
  ].filter((b) => b.value && b.value.trim());

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        size="xl"
        title={entry.title || 'Untitled Entry'}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <CalendarDays className="w-3.5 h-3.5" />
              {formatDisplayDate(entry.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">{words} words</span>
            {entry.yearsAgoLabel && (
              <>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 font-medium">
                  <History className="w-3.5 h-3.5" />
                  {entry.yearsAgoLabel}
                </span>
              </>
            )}
          </span>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between w-full gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleFavorite?.(entry.id)}
                className="dt-btn-secondary"
              >
                <Star className={`w-4 h-4 ${entry.isFavorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                {entry.isFavorite ? 'Favourited' : 'Favourite'}
              </button>
              {!isLocked && (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium text-sm px-3.5 py-2.5 transition"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              )}
            </div>
            {!isLocked ? (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  navigate(`/write/${entry.id}`);
                }}
                className="dt-btn-primary"
              >
                <Pencil className="w-4 h-4" />
                Edit Entry
              </button>
            ) : (
              <button type="button" onClick={onClose} className="dt-btn-secondary">
                Close
              </button>
            )}
          </div>
        }
      >
        <div className="space-y-6">
          {isLocked && <LockedDateBanner />}
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge category={entry.category} />
            <MoodBadge mood={entry.mood} />
            {entry.isLeapDayFallback && (
              <span className="rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 px-2.5 py-1 text-xs font-medium">
                Leap Day Memory (29 Feb)
              </span>
            )}
            {entry.status === 'draft' && (
              <span className="rounded-full bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300 px-2.5 py-1 text-xs font-medium">
                Draft
              </span>
            )}
          </div>

          {safeHtml && (
            <div
              className="diary-prose"
              dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
          )}

          {entry.photos?.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {entry.photos.map((photo) => (
                <figure
                  key={photo.id}
                  className="rounded-2xl overflow-hidden border border-slate-200/70 dark:border-slate-800 bg-lavender-50 dark:bg-navy-900"
                >
                  <img
                    src={photo.url}
                    alt={photo.caption || 'Diary attachment'}
                    className="w-full h-52 object-cover"
                  />
                  {photo.caption && (
                    <figcaption className="px-3.5 py-2 text-xs text-slate-500 dark:text-slate-400">
                      {photo.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          )}

          {structuredBlocks.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {structuredBlocks.map((block) => {
                const Icon = block.icon;
                return (
                  <div
                    key={block.label}
                    className="rounded-xl bg-lavender-50 dark:bg-navy-900/60 border border-slate-200/60 dark:border-slate-800 p-4"
                  >
                    <div className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-wide mb-1.5 ${block.color}`}>
                      <Icon className="w-3.5 h-3.5" />
                      {block.label}
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {block.value}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {entry.tags?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Tag className="w-3.5 h-3.5 text-slate-400" />
              {entry.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-lg bg-slate-100 dark:bg-navy-800 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete this diary entry?"
        message={`"${entry.title || 'Untitled Entry'}" from ${formatDisplayDate(entry.date)} will be permanently removed.`}
        confirmLabel="Delete Entry"
        onConfirm={() => {
          onDelete?.(entry.id);
          onClose?.();
        }}
      />
    </>
  );
}
