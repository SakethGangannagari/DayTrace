import { apiRequest } from './apiClient';
import { DEFAULT_TIMEZONE } from './constants';

export const DEFAULT_USER_PREFERENCES = {
  timezone: import.meta.env.VITE_DEFAULT_TIMEZONE || DEFAULT_TIMEZONE,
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

export async function fetchBootstrapApi(preferredName = '') {
  const qs = preferredName ? `?name=${encodeURIComponent(preferredName)}` : '';
  return apiRequest(`/bootstrap${qs}`);
}

export async function updateProfileApi(updates) {
  const { user } = await apiRequest('/users/me', { method: 'PUT', body: updates });
  return user;
}

export async function updatePreferencesApi(updates) {
  const { preferences } = await apiRequest('/users/me/preferences', {
    method: 'PUT',
    body: updates,
  });
  return preferences;
}

export async function importLocalDataApi({ entries, tasks }) {
  return apiRequest('/users/me/import', {
    method: 'POST',
    body: { entries, tasks },
  });
}

// Diary Entries
export async function fetchEntriesApi(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const suffix = sp.toString() ? `?${sp.toString()}` : '';
  const { entries } = await apiRequest(`/entries${suffix}`);
  return entries;
}

export async function fetchOnThisDayApi(targetDate, includeLeapDay) {
  const sp = new URLSearchParams({ date: targetDate });
  if (includeLeapDay !== undefined) sp.set('includeLeapDay', String(includeLeapDay));
  return apiRequest(`/entries/on-this-day?${sp.toString()}`);
}

export async function saveEntryApi(entryData) {
  if (entryData.id) {
    const { entry } = await apiRequest(`/entries/${encodeURIComponent(entryData.id)}`, {
      method: 'PUT',
      body: entryData,
    });
    return entry;
  }
  const { entry } = await apiRequest('/entries', {
    method: 'POST',
    body: entryData,
  });
  return entry;
}

export async function toggleFavoriteApi(entryId, isFavorite) {
  return apiRequest(`/entries/${encodeURIComponent(entryId)}/favorite`, {
    method: 'PATCH',
    body: { isFavorite },
  });
}

export async function deleteEntryApi(entryId) {
  return apiRequest(`/entries/${encodeURIComponent(entryId)}`, { method: 'DELETE' });
}

// Tasks
export async function fetchTasksApi(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const suffix = sp.toString() ? `?${sp.toString()}` : '';
  const { tasks } = await apiRequest(`/tasks${suffix}`);
  return tasks;
}

export async function addTaskApi(taskData) {
  const { task } = await apiRequest('/tasks', { method: 'POST', body: taskData });
  return task;
}

export async function updateTaskApi(taskId, updates) {
  const { task } = await apiRequest(`/tasks/${encodeURIComponent(taskId)}`, {
    method: 'PATCH',
    body: updates,
  });
  return task;
}

export async function deleteTaskApi(taskId) {
  return apiRequest(`/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
}

// Reminders
export async function fetchRemindersApi() {
  const { reminders } = await apiRequest('/reminders');
  return reminders;
}

export async function addReminderApi(reminderData) {
  const { reminder } = await apiRequest('/reminders', { method: 'POST', body: reminderData });
  return reminder;
}

export async function updateReminderApi(id, updates) {
  const { reminder } = await apiRequest(`/reminders/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: updates,
  });
  return reminder;
}

export async function testReminderApi(id) {
  return apiRequest(`/reminders/${encodeURIComponent(id)}/test`, { method: 'POST' });
}

export async function fetchReminderLogsApi() {
  const { logs } = await apiRequest('/reminders/logs');
  return logs;
}

export async function deleteReminderApi(id) {
  return apiRequest(`/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// Notifications & FCM Push
export async function fetchNotificationsApi() {
  const { notifications } = await apiRequest('/notifications');
  return notifications;
}

export async function createNotificationApi(notif) {
  return apiRequest('/notifications', { method: 'POST', body: notif });
}

export async function markNotificationReadApi(id) {
  return apiRequest(`/notifications/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { read: true },
  });
}

export async function markAllNotificationsReadApi() {
  return apiRequest('/notifications/read-all', { method: 'PATCH' });
}

export async function snoozeNotificationApi(id, minutes) {
  return apiRequest(`/notifications/${encodeURIComponent(id)}/snooze`, {
    method: 'PATCH',
    body: { minutes },
  });
}

export async function fetchPushStatusApi() {
  return apiRequest('/notifications/push-status');
}

export async function registerPushTokenApi(token, deviceLabel) {
  return apiRequest('/notifications/push-token', {
    method: 'POST',
    body: { token, deviceLabel },
  });
}

export async function unregisterPushTokenApi(token) {
  return apiRequest('/notifications/push-token', {
    method: 'DELETE',
    body: { token },
  });
}

// Unified Search (MySQL diary_entries + attachments + tasks)
export async function searchAllApi(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const suffix = sp.toString() ? `?${sp.toString()}` : '';
  return apiRequest(`/search${suffix}`);
}

// Finance Tracker (strictly isolated to /finance page & financial_transactions table)
export async function fetchFinanceTransactionsApi(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const suffix = sp.toString() ? `?${sp.toString()}` : '';
  return apiRequest(`/finance/transactions${suffix}`);
}

export async function createFinanceTransactionApi(payload) {
  const { transaction } = await apiRequest('/finance/transactions', {
    method: 'POST',
    body: payload,
  });
  return transaction;
}

export async function updateFinanceTransactionApi(id, payload) {
  const { transaction } = await apiRequest(`/finance/transactions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: payload,
  });
  return transaction;
}

export async function deleteFinanceTransactionApi(id) {
  return apiRequest(`/finance/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchFinanceOverviewApi(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const suffix = sp.toString() ? `?${sp.toString()}` : '';
  return apiRequest(`/finance/summaries/overview${suffix}`);
}

export async function fetchFinanceChartsApi(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const suffix = sp.toString() ? `?${sp.toString()}` : '';
  return apiRequest(`/finance/charts${suffix}`);
}

export async function fetchFinanceSyncStatusApi() {
  const { sync } = await apiRequest('/finance/sync-status');
  return sync;
}

export async function updateFinanceSyncSettingsApi(payload) {
  const { sync } = await apiRequest('/finance/sync-settings', {
    method: 'PUT',
    body: payload,
  });
  return sync;
}

export async function deleteNotificationApi(id) {
  return apiRequest(`/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// Invite-Only Admin Dashboard (STRICTLY admin-only; never reads private member data)
export async function fetchAdminMembersApi() {
  return apiRequest('/admin/members');
}

export async function addAdminMemberApi(payload) {
  const { member } = await apiRequest('/admin/members', {
    method: 'POST',
    body: payload,
  });
  return member;
}

export async function updateAdminMemberApi(id, payload) {
  const { member } = await apiRequest(`/admin/members/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
  return member;
}

export async function removeAdminMemberApi(id) {
  return apiRequest(`/admin/members/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
