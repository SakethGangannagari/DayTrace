import { fromMysqlDateTime } from './dateUtils.js';

export function mapUserRow(row, settingsRow) {
  if (!row) return null;
  const preferences = mapSettingsRow(settingsRow);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    accessRole: row.access_role || 'member',
    role: row.role || '',
    location: row.location || '',
    bio: row.bio || '',
    avatarUrl: row.avatar_url || '',
    timezone: preferences.timezone,
    joinedAt: row.joined_at ? String(row.joined_at).slice(0, 10) : '',
    preferences,
    createdAt: fromMysqlDateTime(row.created_at),
    updatedAt: fromMysqlDateTime(row.updated_at),
  };
}

export function mapSettingsRow(row) {
  if (!row) {
    return {
      timezone: 'Asia/Kolkata',
      theme: 'light',
      hidePrivateContentInNotifications: true,
      includeLeapDayOnFeb28: true,
      dailyReminderEnabled: true,
      dailyReminderTime: '21:00',
      onThisDayReminderEnabled: true,
      onThisDayReminderTime: '08:00',
      pendingTaskReminderEnabled: true,
      pendingTaskReminderTime: '10:30',
      browserNotificationsEnabled: false,
    };
  }
  return {
    timezone: row.timezone || 'Asia/Kolkata',
    theme: row.theme || 'light',
    hidePrivateContentInNotifications: Boolean(row.hide_private_content),
    includeLeapDayOnFeb28: Boolean(row.include_leap_day_on_feb28),
    dailyReminderEnabled: Boolean(row.daily_reminder_enabled),
    dailyReminderTime: row.daily_reminder_time || '21:00',
    onThisDayReminderEnabled: Boolean(row.on_this_day_reminder_enabled),
    onThisDayReminderTime: row.on_this_day_reminder_time || '08:00',
    pendingTaskReminderEnabled: Boolean(row.pending_task_reminder_enabled),
    pendingTaskReminderTime: row.pending_task_reminder_time || '10:30',
    browserNotificationsEnabled: Boolean(row.browser_notifications_enabled),
  };
}

export function mapEntryRow(row, photos = []) {
  let tags = [];
  if (Array.isArray(row.tags_json)) {
    tags = row.tags_json;
  } else if (typeof row.tags_json === 'string' && row.tags_json.trim()) {
    try {
      const parsed = JSON.parse(row.tags_json);
      if (Array.isArray(parsed)) tags = parsed;
    } catch {
      tags = [];
    }
  }
  return {
    id: row.id,
    title: row.title,
    date: String(row.entry_date).slice(0, 10),
    monthDay: row.month_day,
    year: Number(row.entry_year),
    category: row.category || 'personal',
    mood: row.mood || 'calm',
    contentHtml: row.content_html || '',
    workCompleted: row.work_completed || '',
    pendingWork: row.pending_work || '',
    learnedToday: row.learned_today || '',
    personalExperiences: row.personal_experiences || '',
    tomorrowPlan: row.tomorrow_plan || '',
    tags,
    photos,
    isFavorite: Boolean(row.is_favorite),
    status: row.status || 'published',
    createdAt: fromMysqlDateTime(row.created_at),
    updatedAt: fromMysqlDateTime(row.updated_at),
  };
}

export function mapAttachmentRow(row) {
  return {
    id: row.id,
    entryId: row.entry_id,
    url: row.url,
    caption: row.caption || '',
    mimeType: row.mime_type || 'image/jpeg',
    fileSize: Number(row.file_size) || 0,
  };
}

function trimTime(value) {
  if (!value) return '';
  const m = /^(\d{2}:\d{2})/.exec(String(value).trim());
  return m ? m[1] : '';
}

export function mapTaskRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    status: row.status || 'pending',
    progressPercentage:
      row.progress_percentage === null || row.progress_percentage === undefined
        ? null
        : Number(row.progress_percentage),
    priority: row.priority || 'medium',
    dueDate: row.due_date ? String(row.due_date).slice(0, 10) : '',
    startTime: trimTime(row.start_time),
    endTime: trimTime(row.end_time),
    reminderOption: row.reminder_option || 'none',
    reminderCustomTime: trimTime(row.reminder_custom_time),
    category: row.category || 'work',
    completedAt: fromMysqlDateTime(row.completed_at),
    createdAt: fromMysqlDateTime(row.created_at),
    updatedAt: fromMysqlDateTime(row.updated_at),
  };
}

export function mapReminderRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    time: trimTime(row.reminder_time) || '21:00',
    reminderDate: row.reminder_date ? String(row.reminder_date).slice(0, 10) : '',
    frequency: row.frequency || 'Daily',
    customDays: row.custom_days ? String(row.custom_days).split(',').filter(Boolean) : [],
    type: row.type || 'custom',
    category: row.category || (row.type === 'on_this_day' ? 'on_this_day' : row.type === 'daily_diary' ? 'diary' : row.type === 'pending_tasks' ? 'tasks' : 'custom'),
    enabled: Boolean(row.enabled),
    browserPushEnabled:
      row.browser_push_enabled === undefined || row.browser_push_enabled === null
        ? true
        : Boolean(row.browser_push_enabled),
    builtIn: Boolean(row.built_in),
    taskId: row.task_id || null,
    nextRunAt: fromMysqlDateTime(row.next_run_at),
    lastRunAt: fromMysqlDateTime(row.last_run_at),
    lastStatus: row.last_status || null,
  };
}

export function mapNotificationRow(row) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    type: row.type || 'custom',
    read: Boolean(row.is_read),
    snoozedUntil: fromMysqlDateTime(row.snoozed_until),
    deliveryStatus: row.delivery_status || 'delivered',
    reminderId: row.reminder_id || null,
    pushStatus: row.push_status || null,
    dedupeKey: row.dedupe_key || null,
    link: row.link || '/notifications',
    createdAt: fromMysqlDateTime(row.created_at),
  };
}
