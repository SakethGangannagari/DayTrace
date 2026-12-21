import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Save,
  Star,
  Trash2,
  ArrowLeft,
  ImagePlus,
  X,
  Plus,
  CheckCircle2,
  Clock,
  Lightbulb,
  Heart,
  ArrowRight,
  Sparkles,
  Loader2,
  Send,
  ChevronDown,
  Maximize2,
  Minimize2,
  User,
  Briefcase,
  BookOpen,
  Trophy,
  Plane,
  Activity,
  Tag,
  CalendarDays,
  Smile,
  Layers,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATEGORIES, MOODS } from '../lib/constants';
import {
  LOCKED_DATE_MESSAGE,
  formatDisplayDate,
  formatShortDate,
  isPastCalendarDate,
  parseDateStr,
} from '../lib/dateUtils';
import { countWords } from '../lib/sanitize';
import { RichTextEditor } from '../components/diary/RichTextEditor';
import { MOOD_ICONS } from '../components/diary/MoodBadge';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { CustomDatePicker } from '../components/ui/CustomDatePicker';
import { LockedDateBanner } from '../components/ui/LockedDateBanner';

const GRATITUDE_MARKER = '\n\n[Gratitude]\n';

function splitPersonalAndGratitude(raw = '') {
  const str = String(raw || '');
  if (str.startsWith('[Gratitude]\n')) {
    return { personalExperiences: '', gratitude: str.slice('[Gratitude]\n'.length) };
  }
  const idx = str.indexOf(GRATITUDE_MARKER);
  if (idx === -1) return { personalExperiences: str, gratitude: '' };
  return {
    personalExperiences: str.slice(0, idx),
    gratitude: str.slice(idx + GRATITUDE_MARKER.length),
  };
}

function combinePersonalAndGratitude(personal = '', gratitude = '') {
  const p = String(personal || '').trim();
  const g = String(gratitude || '').trim();
  if (!g) return p;
  if (!p) return `${GRATITUDE_MARKER.trimStart()}${g}`;
  return `${p}${GRATITUDE_MARKER}${g}`;
}

const CATEGORY_ICONS = {
  personal: User,
  work: Briefcase,
  learning: BookOpen,
  achievement: Trophy,
  travel: Plane,
  health: Activity,
  gratitude: Heart,
};

function createBlankForm(defaultDate) {
  return {
    id: null,
    title: '',
    date: defaultDate,
    category: 'personal',
    mood: 'calm',
    contentHtml: '',
    workCompleted: '',
    pendingWork: '',
    learnedToday: '',
    personalExperiences: '',
    tomorrowPlan: '',
    gratitude: '',
    tags: [],
    photos: [],
    isFavorite: false,
    status: 'published',
  };
}

function hydrateFormFromEntry(entry) {
  const { personalExperiences, gratitude } = splitPersonalAndGratitude(entry.personalExperiences);
  return {
    ...entry,
    personalExperiences,
    gratitude,
  };
}

export function WriteDiaryPage() {
  const { entryId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { entries, todayDateStr, saveEntry, deleteEntry, addToast } = useApp();

  const existing = useMemo(
    () => (entryId ? entries.find((e) => e.id === entryId) : null),
    [entryId, entries]
  );

  const initialDate = searchParams.get('date') || todayDateStr;
  const [form, setForm] = useState(() =>
    existing ? hydrateFormFromEntry(existing) : createBlankForm(initialDate)
  );
  const [tagInput, setTagInput] = useState('');
  const [saveState, setSaveState] = useState('idle'); // 'idle' | 'dirty' | 'saving' | 'saved'
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [titleError, setTitleError] = useState('');
  const [dateValidation, setDateValidation] = useState({ valid: true, error: '', raw: '' });
  const [reflectionsOpen, setReflectionsOpen] = useState(() =>
    Boolean(
      existing &&
        (existing.workCompleted ||
          existing.pendingWork ||
          existing.learnedToday ||
          existing.personalExperiences ||
          existing.tomorrowPlan)
    )
  );
  const [focusMode, setFocusMode] = useState(false);

  const hasUnsavedChangesRef = useRef(false);
  const hasInteractedRef = useRef(false);
  const hydratedEntryIdRef = useRef(existing ? existing.id : null);
  const fileInputRef = useRef(null);

  // Sync form when switching routes OR when async entries hydrate after direct reload on /write/:entryId
  useEffect(() => {
    if (entryId) {
      const found = entries.find((e) => e.id === entryId);
      if (found && hydratedEntryIdRef.current !== entryId) {
        hydratedEntryIdRef.current = entryId;
        hasInteractedRef.current = false;
        hasUnsavedChangesRef.current = false;
        setSaveState('idle');
        setTitleError('');
        const hydrated = hydrateFormFromEntry(found);
        setForm(hydrated);
        setDateValidation({ valid: true, error: '', raw: '' });
        if (
          hydrated.workCompleted ||
          hydrated.pendingWork ||
          hydrated.learnedToday ||
          hydrated.personalExperiences ||
          hydrated.tomorrowPlan ||
          hydrated.gratitude
        ) {
          setReflectionsOpen(true);
        }
      }
    } else {
      const targetNewKey = `__new__:${searchParams.get('date') || ''}`;
      if (hydratedEntryIdRef.current !== targetNewKey) {
        hydratedEntryIdRef.current = targetNewKey;
        hasInteractedRef.current = false;
        hasUnsavedChangesRef.current = false;
        setSaveState('idle');
        setTitleError('');
        setDateValidation({ valid: true, error: '', raw: '' });
        setForm(createBlankForm(searchParams.get('date') || todayDateStr));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryId, entries, searchParams.get('date')]);

  // Warn user before closing/refreshing tab with unsaved changes
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (hasUnsavedChangesRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Exit fullscreen focus mode with Escape
  useEffect(() => {
    if (!focusMode) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setFocusMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode]);

  const buildPayload = useCallback(
    (status) => ({
      ...form,
      title: form.title.trim() || (status === 'draft' ? 'Untitled Draft' : ''),
      personalExperiences: combinePersonalAndGratitude(
        form.personalExperiences,
        form.gratitude
      ),
      status,
    }),
    [form]
  );

  // Determine whether the entry (existing OR requested date) is locked in the past
  const isEntryLocked = useMemo(() => {
    if (existing && isPastCalendarDate(existing.date, todayDateStr)) return true;
    if (isPastCalendarDate(form.date, todayDateStr)) return true;
    return false;
  }, [existing, form.date, todayDateStr]);

  // Automatic debounced draft saving (never runs on locked past dates or invalid/incomplete dates)
  useEffect(() => {
    if (!hasInteractedRef.current) return;
    if (isEntryLocked) return;
    if (!dateValidation.valid || !parseDateStr(form.date)) {
      setSaveState('dirty');
      return;
    }
    if (!form.title.trim() && !form.contentHtml.trim() && !form.workCompleted.trim()) return;

    setSaveState('saving');
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const targetStatus =
          existing?.status === 'published'
            ? 'published'
            : form.status === 'published' && form.id
            ? 'published'
            : 'draft';
        const savedId = await saveEntry(buildPayload(targetStatus));
        if (cancelled) return;
        if (!form.id && savedId) {
          setForm((prev) => ({ ...prev, id: savedId }));
        }
        hasUnsavedChangesRef.current = false;
        setSaveState('saved');
        setLastSavedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        );
      } catch {
        if (!cancelled) setSaveState('dirty');
      }
    }, 1200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    form.title,
    form.date,
    dateValidation.valid,
    form.category,
    form.mood,
    form.contentHtml,
    form.workCompleted,
    form.pendingWork,
    form.learnedToday,
    form.personalExperiences,
    form.tomorrowPlan,
    form.gratitude,
    form.tags,
    form.photos,
    form.isFavorite,
  ]);

  const handleSave = useCallback(
    async (status) => {
      if (isEntryLocked) {
        addToast(LOCKED_DATE_MESSAGE, 'error');
        return;
      }
      if (!dateValidation.valid || !parseDateStr(form.date)) {
        addToast(
          dateValidation.error || 'Please enter a valid Entry Date (DD-MM-YYYY) before saving.',
          'error'
        );
        return;
      }
      if (status === 'published' && !form.title.trim()) {
        setTitleError('Give your diary entry a title before publishing.');
        return;
      }
      hasInteractedRef.current = false;
      setSaveState('saving');
      try {
        const savedId = await saveEntry(buildPayload(status));
        hydratedEntryIdRef.current = savedId;
        setForm((prev) => ({ ...prev, id: savedId, status }));
        hasUnsavedChangesRef.current = false;
        setSaveState('saved');
        setLastSavedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        );
        addToast(
          status === 'draft'
            ? 'Draft saved.'
            : existing
            ? 'Entry updated.'
            : 'Entry published.'
        );
        if (status === 'published') {
          navigate(`/calendar?date=${form.date}`);
        }
      } catch {
        setSaveState('dirty');
      }
    },
    [addToast, buildPayload, dateValidation, existing, form.date, form.title, isEntryLocked, navigate, saveEntry]
  );

  // Ctrl+S / Cmd+S shortcut to save draft immediately
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave(existing?.status === 'published' ? 'published' : 'draft');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, existing?.status]);

  const updateField = (key, value) => {
    if (isEntryLocked) return;
    hasInteractedRef.current = true;
    hasUnsavedChangesRef.current = true;
    if (key === 'title') setTitleError('');
    setSaveState('dirty');
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleBack = () => {
    if (hasUnsavedChangesRef.current) {
      const leave = window.confirm('You have unsaved changes. Leave without saving?');
      if (!leave) return;
    }
    navigate(-1);
  };

  const handleAddTag = () => {
    const clean = tagInput.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!clean || form.tags.includes(clean)) {
      setTagInput('');
      return;
    }
    updateField('tags', [...form.tags, clean]);
    setTagInput('');
  };

  const handleRemoveTag = (tag) => {
    updateField('tags', form.tags.filter((t) => t !== tag));
  };

  const handlePhotoUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    files.forEach((file) => {
      if (!file.type.startsWith('image/')) {
        addToast('Only image files can be attached.', 'error');
        return;
      }
      if (file.size > 1.8 * 1024 * 1024) {
        addToast('Please choose images smaller than 1.8 MB.', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        updateField('photos', [
          ...form.photos,
          {
            id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            url: reader.result,
            caption: file.name.replace(/\.[^.]+$/, ''),
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleRemovePhoto = (id) => {
    updateField('photos', form.photos.filter((p) => p.id !== id));
  };

  const sameDayEntriesCount = useMemo(
    () => entries.filter((e) => e.date === form.date && e.id !== form.id).length,
    [entries, form.date, form.id]
  );

  const wordCount = useMemo(
    () =>
      countWords({
        ...form,
        personalExperiences: combinePersonalAndGratitude(
          form.personalExperiences,
          form.gratitude
        ),
      }),
    [form]
  );
  const readingMinutes = wordCount === 0 ? 0 : Math.max(1, Math.ceil(wordCount / 200));

  const dynamicDateSubtitle = useMemo(() => {
    if (!parseDateStr(form.date)) return 'Select a valid date';
    return formatDisplayDate(form.date, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, [form.date]);

  const reflectionCards = [
    {
      key: 'workCompleted',
      label: 'Work Completed',
      placeholder: 'Milestones finished, tasks shipped, or wins from today...',
      icon: CheckCircle2,
      accent: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-50 dark:bg-emerald-500/15',
    },
    {
      key: 'pendingWork',
      label: 'Pending Work',
      placeholder: 'Open items or follow-ups carrying over...',
      icon: Clock,
      accent: 'text-amber-600 dark:text-amber-400',
      iconBg: 'bg-amber-50 dark:bg-amber-500/15',
    },
    {
      key: 'learnedToday',
      label: "Today's Learning",
      placeholder: 'New concepts, insights, or lessons worth remembering...',
      icon: Lightbulb,
      accent: 'text-[#7C3AED] dark:text-[#C4B5FD]',
      iconBg: 'bg-[#F5F3FF] dark:bg-[#7C3AED]/15',
    },
    {
      key: 'personalExperiences',
      label: 'Personal Experiences',
      placeholder: 'Conversations, moments, or reflections outside of work...',
      icon: Heart,
      accent: 'text-rose-600 dark:text-rose-400',
      iconBg: 'bg-rose-50 dark:bg-rose-500/15',
    },
    {
      key: 'tomorrowPlan',
      label: "Tomorrow's Plan",
      placeholder: 'Top priorities to begin tomorrow with clarity...',
      icon: ArrowRight,
      accent: 'text-sky-600 dark:text-sky-400',
      iconBg: 'bg-sky-50 dark:bg-sky-500/15',
    },
    {
      key: 'gratitude',
      label: 'Gratitude',
      placeholder: 'People, moments, or small things you feel grateful for...',
      icon: Sparkles,
      accent: 'text-teal-600 dark:text-teal-400',
      iconBg: 'bg-teal-50 dark:bg-teal-500/15',
    },
  ];

  const filledReflectionsCount = reflectionCards.filter((c) => form[c.key]?.trim()).length;

  return (
    <div
      className={
        focusMode
          ? 'fixed inset-0 z-50 bg-[#F8FAFC] dark:bg-[#0B1120] overflow-y-auto px-4 sm:px-8 py-6'
          : 'space-y-6'
      }
    >
      <div className={focusMode ? 'max-w-3xl mx-auto space-y-6' : 'space-y-6'}>
        {/* Clean, Notion/Linear-Inspired Header */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2">
          <div className="flex items-start gap-3">
            {!focusMode && (
              <button
                type="button"
                onClick={handleBack}
                title="Go back"
                aria-label="Go back"
                className="mt-1 p-2 rounded-xl bg-white dark:bg-[#151F32] border border-slate-200 dark:border-[#263247] text-slate-600 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:border-slate-300 dark:hover:border-slate-600 transition"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <h1 className="text-2xl sm:text-[26px] font-bold text-[#111827] dark:text-[#F8FAFC] tracking-tight leading-tight">
                  {entryId ? 'Edit Diary Entry' : 'New Diary Entry'}
                </h1>
              </div>
              <p className="text-sm font-medium text-slate-500 dark:text-[#94A3B8]">
                {dynamicDateSubtitle}
              </p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
                <span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
                <span className="text-slate-300 dark:text-[#263247]">•</span>
                <span>{readingMinutes === 0 ? '< 1 min read' : `${readingMinutes} min read`}</span>
                <span className="text-slate-300 dark:text-[#263247]">•</span>
                {saveState === 'saving' && (
                  <span className="inline-flex items-center gap-1.5 text-[#7C3AED] dark:text-[#C4B5FD]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Saving...
                  </span>
                )}
                {saveState === 'saved' && lastSavedAt && (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" />
                    Saved at {lastSavedAt}
                  </span>
                )}
                {saveState === 'dirty' && (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <AlertCircle className="w-3 h-3" />
                    Unsaved changes
                  </span>
                )}
                {saveState === 'idle' && (
                  <span className="text-slate-400 dark:text-[#64748B]">Ready to write</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              title={focusMode ? 'Exit Focus Mode (Esc)' : 'Distraction-free Focus Mode'}
              aria-label="Toggle focus mode"
              className={`dt-btn-secondary px-3 py-2 ${
                focusMode ? 'border-[#7C3AED] text-[#7C3AED] dark:text-[#C4B5FD]' : ''
              }`}
            >
              {focusMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{focusMode ? 'Exit Focus' : 'Focus'}</span>
            </button>

            <button
              type="button"
              onClick={() => updateField('isFavorite', !form.isFavorite)}
              title={form.isFavorite ? 'Remove from favourites' : 'Mark as favourite'}
              aria-label={form.isFavorite ? 'Remove from favourites' : 'Mark as favourite'}
              className={`dt-btn-secondary px-3 py-2 ${
                form.isFavorite
                  ? 'border-amber-300 dark:border-amber-600/70 bg-amber-50/70 dark:bg-amber-500/10 text-amber-600 dark:text-amber-300'
                  : ''
              }`}
            >
              <Star className={`w-4 h-4 ${form.isFavorite ? 'fill-amber-400 text-amber-400' : ''}`} />
            </button>

            {form.id && !focusMode && !isEntryLocked && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                title="Delete entry"
                aria-label="Delete entry"
                className="dt-btn-secondary px-3 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-200 dark:hover:border-rose-900"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              disabled={isEntryLocked}
              onClick={() => handleSave('draft')}
              className="dt-btn-secondary py-2"
              title={isEntryLocked ? LOCKED_DATE_MESSAGE : 'Save Draft (Ctrl+S)'}
            >
              <Save className="w-4 h-4" />
              Save Draft
            </button>

            <button
              type="button"
              disabled={isEntryLocked}
              onClick={() => handleSave('published')}
              className="dt-btn-primary py-2"
              title={isEntryLocked ? LOCKED_DATE_MESSAGE : undefined}
            >
              <Send className="w-4 h-4" />
              {existing?.status === 'published' ? 'Update Entry' : 'Publish Entry'}
            </button>
          </div>
        </header>

        {isEntryLocked && <LockedDateBanner />}

        {/* Main Workspace Grid */}
        <div
          className={
            focusMode
              ? 'space-y-6'
              : 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start'
          }
        >
          {/* Left: Distraction-Free Document Canvas */}
          <div className={focusMode ? 'space-y-6' : 'xl:col-span-8 space-y-6'}>
            <div className="dt-card p-6 sm:p-8 space-y-6">
              <div>
                <input
                  type="text"
                  value={form.title}
                  readOnly={isEntryLocked}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="Give your day a title..."
                  className={`w-full bg-transparent text-2xl sm:text-[32px] leading-tight font-bold text-[#111827] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none tracking-tight ${
                    isEntryLocked ? 'opacity-80 cursor-not-allowed' : ''
                  }`}
                />
                {titleError && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400 mt-2">
                    {titleError}
                  </p>
                )}
                {!focusMode && sameDayEntriesCount > 0 && (
                  <p className="text-xs text-[#7C3AED] dark:text-[#C4B5FD] mt-2">
                    You already have {sameDayEntriesCount}{' '}
                    {sameDayEntriesCount === 1 ? 'entry' : 'entries'} on{' '}
                    {formatShortDate(form.date)}.
                  </p>
                )}
              </div>

              <RichTextEditor
                value={form.contentHtml}
                onChange={(html) => updateField('contentHtml', html)}
                placeholder="What's on your mind today?"
                focusMode={focusMode}
                onToggleFocusMode={() => setFocusMode((v) => !v)}
                totalWordsOverride={wordCount}
              />
            </div>

            {!focusMode && (
              <>
                {/* Collapsible Daily Reflections */}
                <section className="dt-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setReflectionsOpen((v) => !v)}
                    aria-expanded={reflectionsOpen}
                    className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40 transition text-left"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#F5F3FF] dark:bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                        <Layers className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                          Daily Reflections
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                          {filledReflectionsCount > 0
                            ? `${filledReflectionsCount} of ${reflectionCards.length} prompts completed`
                            : 'Optional prompts for work, learning, plans & gratitude'}
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 dark:text-[#94A3B8] transition-transform duration-200 ${
                        reflectionsOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {reflectionsOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="overflow-hidden border-t border-slate-100 dark:border-[#263247]"
                      >
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                          {reflectionCards.map((card) => {
                            const Icon = card.icon;
                            return (
                              <div
                                key={card.key}
                                className="rounded-xl border border-slate-200/80 dark:border-[#263247] bg-[#F8FAFC] dark:bg-[#111827] p-4 space-y-2.5 focus-within:border-[#7C3AED]/60 transition"
                              >
                                <label
                                  htmlFor={`ref-${card.key}`}
                                  className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]"
                                >
                                  <span
                                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg} ${card.accent}`}
                                  >
                                    <Icon className="w-3.5 h-3.5" />
                                  </span>
                                  {card.label}
                                </label>
                                <textarea
                                  id={`ref-${card.key}`}
                                  rows={3}
                                  value={form[card.key]}
                                  onChange={(e) => updateField(card.key, e.target.value)}
                                  placeholder={card.placeholder}
                                  className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] leading-relaxed resize-none focus:outline-none"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>

                {/* Photo Attachments */}
                <section className="dt-card p-6 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                        Photos
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                        Attach snapshots from your day (up to 1.8 MB per image).
                      </p>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="dt-btn-secondary py-2"
                    >
                      <ImagePlus className="w-4 h-4" />
                      Add Photo
                    </button>
                  </div>

                  {form.photos.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      {form.photos.map((photo) => (
                        <div
                          key={photo.id}
                          className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-[#263247] bg-[#F8FAFC] dark:bg-[#111827]"
                        >
                          <img
                            src={photo.url}
                            alt={photo.caption || 'Attachment'}
                            className="w-full h-36 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(photo.id)}
                            className="absolute top-2 right-2 p-1.5 rounded-lg bg-[#0B1120]/75 text-white hover:bg-rose-600 transition"
                            aria-label="Remove photo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="text"
                            value={photo.caption || ''}
                            onChange={(e) =>
                              updateField(
                                'photos',
                                form.photos.map((p) =>
                                  p.id === photo.id ? { ...p, caption: e.target.value } : p
                                )
                              )
                            }
                            placeholder="Add caption..."
                            className="w-full px-3 py-2 text-xs bg-white dark:bg-[#151F32] border-t border-slate-100 dark:border-[#263247] text-slate-700 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full rounded-xl border border-dashed border-slate-300 dark:border-[#263247] py-8 flex flex-col items-center justify-center text-slate-400 dark:text-[#64748B] hover:border-[#7C3AED] hover:text-[#7C3AED] dark:hover:text-[#C4B5FD] transition"
                    >
                      <ImagePlus className="w-5 h-5 mb-2" />
                      <span className="text-xs font-medium">Click to attach photos</span>
                    </button>
                  )}
                </section>
              </>
            )}
          </div>

          {/* Right: Clean Entry Details Panel */}
          {!focusMode && (
            <aside className="xl:col-span-4 xl:sticky xl:top-24">
              <div className="dt-card p-6 space-y-6">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                  Entry Details
                </h2>

                {/* Entry Date */}
                <div className="space-y-2">
                  <label
                    htmlFor="entry-date-picker"
                    className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]"
                  >
                    <CalendarDays className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                    Entry Date
                  </label>
                  <CustomDatePicker
                    id="entry-date-picker"
                    value={form.date}
                    todayDateStr={todayDateStr}
                    minDate={todayDateStr}
                    disabled={isEntryLocked}
                    required
                    allowClear={false}
                    ariaLabel="Entry Date"
                    onChange={(isoDate) => {
                      if (isoDate) updateField('date', isoDate);
                    }}
                    onValidationChange={(state) => setDateValidation(state)}
                  />
                </div>

                <div className="h-px bg-slate-100 dark:bg-[#263247]" />

                {/* Category Chips */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    <Layers className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                    Category
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((cat) => {
                      const Icon = CATEGORY_ICONS[cat.id] || User;
                      const active = form.category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => updateField('category', cat.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition ${
                            active
                              ? 'bg-[#7C3AED] text-white border-[#7C3AED] shadow-sm'
                              : 'bg-[#F8FAFC] dark:bg-[#111827] text-slate-600 dark:text-[#94A3B8] border-slate-200/80 dark:border-[#263247] hover:border-[#7C3AED]/50 hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                          }`}
                        >
                          <Icon
                            className="w-3.5 h-3.5"
                            style={{ color: active ? '#FFFFFF' : cat.color }}
                          />
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="h-px bg-slate-100 dark:bg-[#263247]" />

                {/* Mood Chips */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    <Smile className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                    Mood
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {MOODS.map((m) => {
                      const Icon = MOOD_ICONS[m.id];
                      const active = form.mood === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateField('mood', m.id)}
                          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium border transition ${
                            active
                              ? 'bg-[#F5F3FF] dark:bg-[#7C3AED]/15 border-[#7C3AED] text-[#6D28D9] dark:text-[#F8FAFC] ring-1 ring-[#7C3AED]/20'
                              : 'bg-[#F8FAFC] dark:bg-[#111827] border-slate-200/80 dark:border-[#263247] text-slate-600 dark:text-[#94A3B8] hover:border-[#7C3AED]/50 hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: m.color }} />
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="h-px bg-slate-100 dark:bg-[#263247]" />

                {/* Tags */}
                <div className="space-y-2.5">
                  <label
                    htmlFor="entry-tag-input"
                    className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]"
                  >
                    <Tag className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
                    Tags
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="entry-tag-input"
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="Add tag & press Enter"
                      className="dt-input py-2"
                    />
                    <button
                      type="button"
                      onClick={handleAddTag}
                      title="Add tag"
                      aria-label="Add tag"
                      className="dt-btn-secondary px-3 py-2 shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  {form.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {form.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 rounded-md bg-[#F5F3FF] dark:bg-[#7C3AED]/15 text-[#6D28D9] dark:text-[#C4B5FD] px-2.5 py-1 text-xs font-medium"
                        >
                          #{tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            aria-label={`Remove ${tag}`}
                            className="hover:text-rose-500 transition"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>

      <ConfirmModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this diary entry?"
        message={`"${form.title || 'Untitled Entry'}" will be permanently removed from DayTrace.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          await deleteEntry(form.id);
          hasUnsavedChangesRef.current = false;
          navigate('/calendar');
        }}
      />
    </div>
  );
}
