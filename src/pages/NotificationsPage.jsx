import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock,
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  History,
  Loader2,
  PenSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  addDays,
  formatDisplayDate,
  formatRelativeTime,
  getNowInTimezone,
} from '../lib/dateUtils';
import { format24To12 } from '../lib/timeUtils';
import {
  enableBrowserPushMessaging,
  getBrowserNotificationPermission,
  getDeviceLabel,
  getStoredFcmToken,
  isVapidConfigured,
  saveStoredFcmToken,
} from '../lib/fcm';
import {
  fetchPushStatusApi,
  fetchReminderLogsApi,
  registerPushTokenApi,
  unregisterPushTokenApi,
} from '../lib/apiService';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { ReminderFormModal } from '../components/notifications/ReminderFormModal';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'on_this_day', label: 'On This Day' },
  { id: 'daily_diary', label: 'Diary' },
  { id: 'pending_tasks', label: 'Tasks' },
  { id: 'custom', label: 'Custom' },
];

const TYPE_META = {
  on_this_day: {
    icon: History,
    bg: 'bg-[#F5F3FF] dark:bg-[#7C3AED]/20 text-[#7C3AED] dark:text-[#C4B5FD]',
    label: 'On This Day',
  },
  daily_diary: {
    icon: PenSquare,
    bg: 'bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-300',
    label: 'Diary',
  },
  pending_tasks: {
    icon: CheckSquare,
    bg: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-300',
    label: 'Tasks',
  },
  milestone: {
    icon: Sparkles,
    bg: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-300',
    label: 'Milestone',
  },
  custom: {
    icon: Bell,
    bg: 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-[#CBD5E1]',
    label: 'Custom',
  },
};

function formatNextRun(isoString, timezone) {
  if (!isoString) return 'Not scheduled';
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return 'Not scheduled';
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timezone || 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return 'Scheduled';
  }
}

function formatFrequencyLabel(rem) {
  if (rem.frequency === 'Custom days') {
    return rem.customDays?.length ? rem.customDays.join(', ') : 'Custom days';
  }
  if (rem.frequency === 'Once' && rem.reminderDate) {
    return `Once · ${formatDisplayDate(rem.reminderDate, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }
  return rem.frequency || 'Daily';
}

function formatExactTime(isoString, timezone) {
  if (!isoString) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timezone || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(isoString));
  } catch {
    return '';
  }
}

export function NotificationsPage() {
  const {
    notifications,
    reminders,
    preferences,
    todayDateStr,
    unreadCount,
    updatePreferences,
    addReminder,
    updateReminder,
    deleteReminder,
    triggerTestReminder,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    snoozeNotification,
    addToast,
  } = useApp();

  const [tab, setTab] = useState('all');
  const [modalState, setModalState] = useState({ open: false, reminder: null, key: 0 });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [testingId, setTestingId] = useState('');
  const [snoozeOpenId, setSnoozeOpenId] = useState('');
  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState([]);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState({
    serverConfigured: false,
    tokenCount: 0,
    browserNotificationsEnabled: false,
  });

  const browserPermission = getBrowserNotificationPermission();
  const vapidReady = isVapidConfigured();
  const isFullyEnabled =
    browserPermission === 'granted' &&
    pushStatus.tokenCount > 0 &&
    pushStatus.serverConfigured;

  const loadPushAndLogs = useCallback(async () => {
    try {
      const [ps, lg] = await Promise.all([
        fetchPushStatusApi(),
        fetchReminderLogsApi(),
      ]);
      if (ps) setPushStatus(ps);
      if (Array.isArray(lg)) setLogs(lg);
    } catch {
      // ignore initial status fetch errors
    }
  }, []);

  useEffect(() => {
    refreshNotifications();
    loadPushAndLogs();
  }, [refreshNotifications, loadPushAndLogs]);

  // Close snooze dropdown on outside click
  useEffect(() => {
    if (!snoozeOpenId) return undefined;
    const onDocClick = () => setSnoozeOpenId('');
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [snoozeOpenId]);

  const handleEnablePush = async () => {
    setPushBusy(true);
    try {
      const res = await enableBrowserPushMessaging();
      if (res.ok && res.token) {
        await registerPushTokenApi(res.token, getDeviceLabel());
        await updatePreferences({ browserNotificationsEnabled: true });
        await loadPushAndLogs();
        addToast('Browser push notifications registered on this device.');
      } else {
        if (res.status === 'missing_vapid') {
          await updatePreferences({ browserNotificationsEnabled: false });
        }
        addToast(res.message, 'info');
      }
    } catch (err) {
      addToast(err?.message || 'Could not enable push notifications.', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    try {
      const existingToken = getStoredFcmToken();
      await unregisterPushTokenApi(existingToken || undefined);
      saveStoredFcmToken('');
      await updatePreferences({ browserNotificationsEnabled: false });
      await loadPushAndLogs();
      addToast('Browser push disabled for this device.', 'info');
    } catch (err) {
      addToast(err?.message || 'Could not disable push.', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestReminder = async (rem) => {
    setTestingId(rem.id);
    try {
      const res = await triggerTestReminder(rem.id);
      await loadPushAndLogs();
      if (res?.notification) {
        if (res.push?.status === 'sent') {
          addToast('Test notification delivered in-app and via browser push.');
        } else {
          addToast('Test notification delivered to your Notification Centre.');
        }
        // Also display local foreground browser notification when user explicitly opted in
        if (
          browserPermission === 'granted' &&
          rem.browserPushEnabled &&
          res.push?.status !== 'sent'
        ) {
          try {
            new Notification(res.notification.title, {
              body: res.notification.body,
              icon: '/favicon.svg',
            });
          } catch {
            // ignore notification constructor errors in restricted contexts
          }
        }
      }
    } finally {
      setTestingId('');
    }
  };

  const handleSaveReminder = async (payload) => {
    if (modalState.reminder) {
      await updateReminder(modalState.reminder.id, payload);
      addToast('Reminder updated and rescheduled.');
    } else {
      await addReminder(payload);
    }
    await loadPushAndLogs();
  };

  // Filtered notifications
  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (tab === 'unread') return !n.read;
      if (tab === 'all') return true;
      if (tab === 'custom') {
        return !['on_this_day', 'daily_diary', 'pending_tasks'].includes(n.type);
      }
      return n.type === tab;
    });
  }, [notifications, tab]);

  // Group notifications by local date (Today / Yesterday / DD Month YYYY)
  const groupedNotifications = useMemo(() => {
    const yesterdayStr = addDays(todayDateStr, -1);
    const map = new Map();
    for (const n of filtered) {
      const dt = n.createdAt ? new Date(n.createdAt) : new Date();
      const dateStr = getNowInTimezone(preferences.timezone, dt).dateStr;
      let label = formatDisplayDate(dateStr, {
        weekday: 'short',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      if (dateStr === todayDateStr) label = 'Today';
      else if (dateStr === yesterdayStr) label = 'Yesterday';
      if (!map.has(label)) map.set(label, []);
      map.get(label).push(n);
    }
    return Array.from(map.entries());
  }, [filtered, todayDateStr, preferences.timezone]);

  const activeRemindersCount = reminders.filter((r) => r.enabled).length;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827] dark:text-[#F8FAFC] tracking-tight">
            Notifications & Reminders
          </h1>
          <p className="text-sm text-slate-500 dark:text-[#94A3B8] mt-1">
            Automated daily schedules in {preferences.timezone} · {activeRemindersCount} active{' '}
            {activeRemindersCount === 1 ? 'reminder' : 'reminders'}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setModalState((prev) => ({ open: true, reminder: null, key: prev.key + 1 }))
          }
          className="dt-btn-primary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Reminder
        </button>
      </div>

      {/* Browser Push & Privacy Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="dt-card p-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isFullyEnabled
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                  : 'bg-[#F5F3FF] dark:bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C4B5FD]'
              }`}
            >
              {isFullyEnabled ? <BellRing className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                  Browser Push Notifications
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                    isFullyEnabled
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                      : browserPermission === 'denied'
                      ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60'
                      : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#1E293B] dark:text-[#94A3B8] dark:border-[#334155]'
                  }`}
                >
                  {isFullyEnabled
                    ? 'Enabled'
                    : browserPermission === 'denied'
                    ? 'Blocked'
                    : browserPermission === 'unsupported'
                    ? 'Unsupported'
                    : !vapidReady || !pushStatus.serverConfigured
                    ? 'Setup Required'
                    : 'Not Enabled'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed">
                {isFullyEnabled
                  ? `Registered on ${pushStatus.tokenCount} ${
                      pushStatus.tokenCount === 1 ? 'device' : 'devices'
                    }. You’ll receive timely push alerts even when DayTrace is in the background.`
                  : browserPermission === 'denied'
                  ? 'Notifications are blocked in your browser site settings. In-app reminders continue normally.'
                  : !vapidReady || !pushStatus.serverConfigured
                  ? 'In-app scheduled reminders are active. To enable background web push, configure the Firebase Web Push key and server credentials.'
                  : 'Permission is requested only when you opt in. Enable push alerts to get notified outside the tab.'}
              </p>
            </div>
          </div>

          {isFullyEnabled ? (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleDisablePush}
              className="dt-btn-secondary shrink-0 text-xs px-3 py-2"
            >
              {pushBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Disable'}
            </button>
          ) : (
            <button
              type="button"
              disabled={pushBusy || browserPermission === 'unsupported' || browserPermission === 'denied'}
              onClick={handleEnablePush}
              className="dt-btn-secondary shrink-0 text-xs px-3 py-2 disabled:opacity-50"
            >
              {pushBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Enable Push'}
            </button>
          )}
        </div>

        <div className="dt-card p-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                Privacy-Safe Previews
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1 leading-relaxed">
                Keep personal diary titles and private notes hidden in lock-screen and browser notification previews.
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
            <input
              type="checkbox"
              checked={preferences.hidePrivateContentInNotifications}
              onChange={(e) =>
                updatePreferences({ hidePrivateContentInNotifications: e.target.checked })
              }
              className="sr-only peer"
            />
            <div className="w-10 h-6 bg-slate-200 dark:bg-[#1E293B] peer-focus:outline-none rounded-full peer peer-checked:bg-[#7C3AED] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-4" />
          </label>
        </div>
      </div>

      {/* Main Grid: Notification Centre + Scheduled Reminder Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Scheduled Reminders Cards */}
        <section className="xl:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#111827] dark:text-[#F8FAFC]">
                Scheduled Reminders
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Manage timings, recurrence, and test alerts
              </p>
            </div>
          </div>

          {reminders.length === 0 ? (
            <div className="dt-card">
              <EmptyState
                icon={AlarmClock}
                title="No reminders scheduled"
                description="Create a custom reminder to stay on top of your diary and tasks."
                action={
                  <button
                    type="button"
                    onClick={() =>
                      setModalState((prev) => ({ open: true, reminder: null, key: prev.key + 1 }))
                    }
                    className="dt-btn-primary"
                  >
                    <Plus className="w-4 h-4" />
                    New Reminder
                  </button>
                }
              />
            </div>
          ) : (
            <div className="space-y-3.5">
              {reminders.map((rem) => {
                const catKey =
                  rem.type === 'on_this_day'
                    ? 'on_this_day'
                    : rem.type === 'daily_diary'
                    ? 'daily_diary'
                    : rem.type === 'pending_tasks'
                    ? 'pending_tasks'
                    : rem.category === 'diary'
                    ? 'daily_diary'
                    : rem.category === 'tasks'
                    ? 'pending_tasks'
                    : rem.category === 'on_this_day'
                    ? 'on_this_day'
                    : 'custom';
                const meta = TYPE_META[catKey] || TYPE_META.custom;
                const Icon = meta.icon;

                return (
                  <div
                    key={rem.id}
                    className={`dt-card p-5 space-y-3.5 transition ${
                      rem.enabled
                        ? 'hover:border-[#7C3AED]/45'
                        : 'opacity-80 bg-slate-50/70 dark:bg-[#101828]/80'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.bg}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
                              {rem.title}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                rem.enabled
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'bg-slate-200/70 text-slate-600 dark:bg-[#1E293B] dark:text-[#94A3B8]'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  rem.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                              {rem.enabled ? 'Active' : 'Paused'}
                            </span>
                          </div>
                          {rem.description && (
                            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1 leading-relaxed">
                              {rem.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Enable / Disable Toggle */}
                      <label
                        className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5"
                        title={rem.enabled ? 'Pause reminder' : 'Enable reminder'}
                      >
                        <input
                          type="checkbox"
                          checked={rem.enabled}
                          onChange={async (e) => {
                            await updateReminder(rem.id, { enabled: e.target.checked });
                            addToast(
                              e.target.checked ? 'Reminder enabled.' : 'Reminder paused.',
                              'info'
                            );
                          }}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-slate-200 dark:bg-[#1E293B] rounded-full peer peer-checked:bg-[#7C3AED] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
                      </label>
                    </div>

                    {/* Time, Frequency & Next Run */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2.5 border-t border-slate-100 dark:border-[#263247] text-xs">
                      <div className="flex items-center gap-2 text-[#111827] dark:text-[#E2E8F0] font-medium">
                        <Clock className="w-3.5 h-3.5 text-[#7C3AED]" />
                        <span className="tabular-nums">{format24To12(rem.time)}</span>
                        <span className="rounded-md bg-slate-100 dark:bg-[#111827] border border-slate-200/70 dark:border-[#263247] px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-[#CBD5E1]">
                          {formatFrequencyLabel(rem)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#94A3B8] sm:justify-end">
                        <CalendarClock className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        <span className="truncate">
                          {rem.enabled ? formatNextRun(rem.nextRunAt, preferences.timezone) : 'Paused'}
                        </span>
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setModalState((prev) => ({
                              open: true,
                              reminder: rem,
                              key: prev.key + 1,
                            }))
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#263247] bg-white dark:bg-[#111827] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#7C3AED]/50 hover:text-[#7C3AED] transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={testingId === rem.id}
                          onClick={() => handleTestReminder(rem)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5F3FF] dark:bg-[#7C3AED]/15 text-[#6D28D9] dark:text-[#C4B5FD] hover:bg-[#EDE9FE] dark:hover:bg-[#7C3AED]/25 px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50"
                        >
                          {testingId === rem.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          Test Notification
                        </button>
                      </div>

                      {!rem.builtIn && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rem)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
                          aria-label="Delete reminder"
                          title="Delete reminder"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Subtle collapsible delivery activity log */}
          <div className="dt-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowLogs((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-white transition"
            >
              <span>Recent Delivery Activity ({logs.length})</span>
              {showLogs ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showLogs && (
              <div className="border-t border-slate-100 dark:border-[#263247] max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-[#263247]/60">
                {logs.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400">No reminder activity recorded yet.</p>
                ) : (
                  logs.slice(0, 15).map((log) => (
                    <div key={log.id} className="px-4 py-2.5 text-[11px] flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold capitalize text-[#111827] dark:text-[#E2E8F0]">
                          {log.channel === 'fcm' ? 'Browser Push' : 'In-App'} · {log.status}
                        </span>
                        {log.reason && (
                          <p className="text-slate-500 dark:text-[#94A3B8] truncate">{log.reason}</p>
                        )}
                      </div>
                      <span className="text-slate-400 whitespace-nowrap tabular-nums">
                        {formatRelativeTime(log.attemptedAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </section>

        {/* Notification Centre */}
        <section className="xl:col-span-7 dt-card">
          <div className="px-5 py-4 rounded-t-2xl border-b border-slate-100 dark:border-[#263247] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold text-[#111827] dark:text-[#F8FAFC]">
                Notification Centre
              </h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#7C3AED] text-white text-[11px] font-semibold px-2 py-0.5 tabular-nums">
                  {unreadCount} unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C3AED] dark:text-[#A78BFA] hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all as read
              </button>
            )}
          </div>

          {/* Filter Tabs */}
          <div className="px-5 py-3 border-b border-slate-100 dark:border-[#263247] flex flex-wrap gap-1.5">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  tab === t.id
                    ? 'bg-[#7C3AED] text-white shadow-sm'
                    : 'text-slate-600 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-[#1E293B]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {groupedNotifications.length === 0 ? (
            <EmptyState
              icon={BellOff}
              title="You’re all caught up"
              description="No notifications match this filter right now."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#263247]">
              {groupedNotifications.map(([dateLabel, items]) => (
                <div key={dateLabel}>
                  <div className="px-5 py-2 bg-slate-50/80 dark:bg-[#101828]/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                    {dateLabel}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-[#263247]/70">
                    {items.map((notif) => {
                      const meta = TYPE_META[notif.type] || TYPE_META.custom;
                      const Icon = meta.icon;
                      return (
                        <div
                          key={notif.id}
                          className={`p-4 sm:px-5 flex items-start gap-3.5 transition ${
                            !notif.read ? 'bg-[#F5F3FF]/50 dark:bg-[#7C3AED]/10' : ''
                          }`}
                        >
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.bg}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                                <span>{notif.title}</span>
                                {!notif.read && (
                                  <span className="w-2 h-2 rounded-full bg-[#7C3AED] shrink-0" />
                                )}
                              </h3>
                              <span
                                title={formatExactTime(notif.createdAt, preferences.timezone)}
                                className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums"
                              >
                                {formatRelativeTime(notif.createdAt)} ·{' '}
                                {formatExactTime(notif.createdAt, preferences.timezone)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1 leading-relaxed">
                              {notif.body}
                            </p>

                            <div className="flex flex-wrap items-center gap-3 mt-2.5">
                              {notif.link && (
                                <Link
                                  to={notif.link}
                                  onClick={() => markNotificationRead(notif.id)}
                                  className="text-xs font-semibold text-[#7C3AED] dark:text-[#A78BFA] hover:underline"
                                >
                                  Open →
                                </Link>
                              )}

                              {!notif.read && (
                                <button
                                  type="button"
                                  onClick={() => markNotificationRead(notif.id)}
                                  className="text-xs text-slate-500 hover:text-[#111827] dark:hover:text-white"
                                >
                                  Mark as read
                                </button>
                              )}

                              {/* Snooze Menu (5, 10, 15 min) */}
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSnoozeOpenId((prev) => (prev === notif.id ? '' : notif.id));
                                  }}
                                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#7C3AED] dark:hover:text-[#C4B5FD]"
                                >
                                  <AlarmClock className="w-3.5 h-3.5" />
                                  Snooze
                                </button>
                                {snoozeOpenId === notif.id && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute left-0 top-6 z-40 w-36 rounded-xl bg-white dark:bg-[#101828] border border-slate-200 dark:border-[#263247] shadow-2xl p-1"
                                  >
                                    {[5, 10, 15].map((mins) => (
                                      <button
                                        key={mins}
                                        type="button"
                                        onClick={() => {
                                          setSnoozeOpenId('');
                                          snoozeNotification(notif.id, mins);
                                        }}
                                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-[#F5F3FF] dark:hover:bg-[#7C3AED]/20"
                                      >
                                        {mins} minutes
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => deleteNotification(notif.id)}
                                className="text-xs text-slate-400 hover:text-rose-600 ml-auto inline-flex items-center gap-1"
                                aria-label="Clear notification"
                                title="Clear notification"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Clear</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Reminder Modal */}
      {modalState.open && (
        <ReminderFormModal
          key={modalState.key}
          open={modalState.open}
          onClose={() => setModalState((prev) => ({ ...prev, open: false, reminder: null }))}
          initialReminder={modalState.reminder}
          todayDateStr={todayDateStr}
          onSave={handleSaveReminder}
        />
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete reminder?"
        message={`Remove "${deleteTarget?.title}"? Future scheduled notifications for this reminder will stop immediately.`}
        confirmLabel="Delete Reminder"
        danger
        onConfirm={() => deleteTarget && deleteReminder(deleteTarget.id)}
      />
    </div>
  );
}
