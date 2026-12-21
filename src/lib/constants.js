export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export const TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+05:30)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+04:00)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT, UTC+08:00)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST, UTC+09:00)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin (CET/CEST)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
  { value: 'America/Chicago', label: 'America/Chicago (CST/CDT)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST/PDT)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST/AEDT)' },
];

export const CATEGORIES = [
  { id: 'personal', label: 'Personal', color: '#6366F1', bg: 'bg-indigo-50 dark:bg-indigo-500/15', text: 'text-indigo-700 dark:text-indigo-300' },
  { id: 'work', label: 'Work', color: '#7C3AED', bg: 'bg-brand-50 dark:bg-brand-500/15', text: 'text-brand-700 dark:text-brand-300' },
  { id: 'learning', label: 'Learning', color: '#059669', bg: 'bg-emerald-50 dark:bg-emerald-500/15', text: 'text-emerald-700 dark:text-emerald-300' },
  { id: 'achievement', label: 'Achievement', color: '#D97706', bg: 'bg-amber-50 dark:bg-amber-500/15', text: 'text-amber-700 dark:text-amber-300' },
  { id: 'travel', label: 'Travel', color: '#0284C7', bg: 'bg-sky-50 dark:bg-sky-500/15', text: 'text-sky-700 dark:text-sky-300' },
  { id: 'health', label: 'Health', color: '#E11D48', bg: 'bg-rose-50 dark:bg-rose-500/15', text: 'text-rose-700 dark:text-rose-300' },
  { id: 'gratitude', label: 'Gratitude', color: '#0D9488', bg: 'bg-teal-50 dark:bg-teal-500/15', text: 'text-teal-700 dark:text-teal-300' },
];

export const MOODS = [
  { id: 'happy', label: 'Happy', color: '#10B981', score: 5, bg: 'bg-emerald-50 dark:bg-emerald-500/15', text: 'text-emerald-700 dark:text-emerald-300' },
  { id: 'excited', label: 'Excited', color: '#7C3AED', score: 5, bg: 'bg-brand-50 dark:bg-brand-500/15', text: 'text-brand-700 dark:text-brand-300' },
  { id: 'calm', label: 'Calm', color: '#0EA5E9', score: 4, bg: 'bg-sky-50 dark:bg-sky-500/15', text: 'text-sky-700 dark:text-sky-300' },
  { id: 'focused', label: 'Focused', color: '#6366F1', score: 4, bg: 'bg-indigo-50 dark:bg-indigo-500/15', text: 'text-indigo-700 dark:text-indigo-300' },
  { id: 'neutral', label: 'Neutral', color: '#64748B', score: 3, bg: 'bg-slate-100 dark:bg-slate-500/15', text: 'text-slate-700 dark:text-slate-300' },
  { id: 'sad', label: 'Sad', color: '#3B82F6', score: 2, bg: 'bg-blue-50 dark:bg-blue-500/15', text: 'text-blue-700 dark:text-blue-300' },
  { id: 'stressed', label: 'Stressed', color: '#E11D48', score: 1, bg: 'bg-rose-50 dark:bg-rose-500/15', text: 'text-rose-700 dark:text-rose-300' },
];

// Graceful aliases for any earlier stored mood IDs
const MOOD_ALIASES = {
  amazing: 'excited',
  reflective: 'neutral',
  tired: 'sad',
};

export const TASK_STATUSES = [
  {
    id: 'pending',
    label: 'Pending',
    color: '#F59E0B',
    badge:
      'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
  },
  {
    id: 'in_progress',
    label: 'In Progress',
    color: '#3B82F6',
    badge:
      'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 border-blue-200/80 dark:border-blue-500/30',
  },
  {
    id: 'on_hold',
    label: 'On Hold',
    color: '#A855F7',
    badge:
      'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300 border-purple-200/80 dark:border-purple-500/30',
  },
  {
    id: 'completed',
    label: 'Completed',
    color: '#10B981',
    badge:
      'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
  },
];

export const OVERDUE_STATUS_META = {
  id: 'overdue',
  label: 'Overdue',
  color: '#EF4444',
  badge:
    'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300 border-red-200/80 dark:border-red-500/30',
};

export function isTaskOverdue(task, todayDateStr) {
  if (!task || !task.dueDate || task.status === 'completed') return false;
  return task.dueDate < todayDateStr;
}

export const TASK_PRIORITIES = [
  { id: 'low', label: 'Low', dot: 'bg-slate-400', badge: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  { id: 'medium', label: 'Medium', dot: 'bg-sky-500', badge: 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300' },
  { id: 'high', label: 'High', dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
  { id: 'urgent', label: 'Urgent', dot: 'bg-rose-500', badge: 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300' },
];

export function getCategoryMeta(id) {
  return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
}

export function getMoodMeta(id) {
  const normalized = MOOD_ALIASES[id] || id;
  return MOODS.find((m) => m.id === normalized) || MOODS[2];
}

export function getStatusMeta(id) {
  return TASK_STATUSES.find((s) => s.id === id) || TASK_STATUSES[0];
}

export function getPriorityMeta(id) {
  return TASK_PRIORITIES.find((p) => p.id === id) || TASK_PRIORITIES[1];
}
