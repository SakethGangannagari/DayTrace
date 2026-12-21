import { useEffect, useRef, useState } from 'react';
import {
  User,
  Lock,
  Bell,
  Palette,
  Globe2,
  Download,
  FileText,
  UploadCloud,
  Camera,
  Sun,
  Moon,
  Monitor,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { TIMEZONES } from '../lib/constants';
import { formatClock, formatFullDateInTz } from '../lib/dateUtils';
import { exportDataAsJson, exportDiaryAsPdf } from '../lib/exportUtils';

export function SettingsPage() {
  const {
    user,
    entries,
    tasks,
    reminders,
    preferences,
    preservedLocal,
    importingLocal,
    importLocalData,
    updateProfile,
    updatePreferences,
    changePassword,
    addToast,
  } = useApp();
  const { theme, setTheme } = useTheme();
  const avatarRef = useRef(null);

  const [profile, setProfile] = useState({
    name: user?.name || '',
    email: user?.email || '',
    role: user?.role || '',
    location: user?.location || '',
    bio: user?.bio || '',
  });
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [pwMessage, setPwMessage] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setProfile({
      name: user.name || '',
      email: user.email || '',
      role: user.role || '',
      location: user.location || '',
      bio: user.bio || '',
    });
  }, [user]);

  const handleProfileSave = (e) => {
    e.preventDefault();
    updateProfile(profile);
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 350 * 1024) {
      addToast('Please pick an image smaller than 350 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => updateProfile({ avatarUrl: reader.result });
    reader.readAsDataURL(file);
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (!passwords.current) {
      setPwMessage('Please enter your current password.');
      return;
    }
    if (passwords.next.length < 6) {
      setPwMessage('New password must be at least 6 characters.');
      return;
    }
    if (passwords.next !== passwords.confirm) {
      setPwMessage('New passwords do not match.');
      return;
    }
    setPwMessage('');
    setPwSaving(true);
    try {
      await changePassword(passwords.current, passwords.next);
      setPasswords({ current: '', next: '', confirm: '' });
    } catch (err) {
      setPwMessage(err.message);
    } finally {
      setPwSaving(false);
    }
  };

  const handleExportPdf = () => {
    exportDiaryAsPdf(entries, user);
    addToast('Diary exported as PDF.');
  };

  const handleExportJson = () => {
    exportDataAsJson({
      exportedAt: new Date().toISOString(),
      app: 'DayTrace',
      user,
      preferences,
      entries,
      tasks,
      reminders,
    });
    addToast('Full backup exported as JSON.');
  };

  const initials = (user?.name || 'DT')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6 max-w-4xl pb-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Manage your profile, timezone, theme, privacy, and backups.
        </p>
      </div>

      {/* Profile */}
      <section className="dt-card p-6 space-y-5">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
          <User className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          Profile Information
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="relative">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-brand-600 text-white font-bold text-xl flex items-center justify-center">
                {initials}
              </div>
            )}
            <button
              type="button"
              onClick={() => avatarRef.current?.click()}
              className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-center text-slate-600 dark:text-slate-200 hover:text-brand-600"
              aria-label="Upload profile picture"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <input ref={avatarRef} type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">{user?.name}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</div>
            {user?.avatarUrl && (
              <button
                type="button"
                onClick={() => updateProfile({ avatarUrl: '' })}
                className="text-xs text-rose-500 hover:underline"
              >
                Remove photo
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleProfileSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Full Name</label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="dt-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Email Address</label>
            <input
              type="email"
              value={profile.email}
              readOnly
              className="dt-input opacity-70 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Role / Profession</label>
            <input
              type="text"
              value={profile.role}
              onChange={(e) => setProfile({ ...profile, role: e.target.value })}
              className="dt-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Location</label>
            <input
              type="text"
              value={profile.location}
              onChange={(e) => setProfile({ ...profile, location: e.target.value })}
              className="dt-input"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Short Bio</label>
            <textarea
              rows={2}
              value={profile.bio}
              onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
              className="dt-input resize-none"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="dt-btn-primary">Save Profile</button>
          </div>
        </form>
      </section>

      {/* Theme & Timezone */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="dt-card p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
            <Palette className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            Appearance & Theme
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'system', label: 'System', icon: Monitor },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border py-3 px-2 text-xs font-medium transition ${
                    active
                      ? 'bg-brand-50 dark:bg-brand-900/30 border-brand-500 text-brand-700 dark:text-brand-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-brand-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="dt-card p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
            <Globe2 className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            Timezone Settings
          </div>
          <select
            value={preferences.timezone}
            onChange={(e) => {
              updatePreferences({ timezone: e.target.value });
              addToast(`Timezone updated to ${e.target.value}.`);
            }}
            className="dt-input"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>{tz.label}</option>
            ))}
          </select>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Local time preview:{' '}
            <strong className="text-slate-700 dark:text-slate-200 tabular-nums">
              {formatFullDateInTz(preferences.timezone)} · {formatClock(preferences.timezone)}
            </strong>
          </p>
        </section>
      </div>

      {/* Notification Preferences */}
      <section className="dt-card p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
          <Bell className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          Notification & Memory Preferences
        </div>
        <div className="space-y-3">
          {[
            {
              key: 'hidePrivateContentInNotifications',
              title: 'Hide private diary content in notification previews',
              desc: 'Prevents entry titles and text from appearing in browser or lock-screen alerts.',
            },
            {
              key: 'includeLeapDayOnFeb28',
              title: 'Show February 29 memories on February 28 in non-leap years',
              desc: 'Ensures leap-day memories are rediscovered every year even outside leap years.',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-start justify-between gap-4 rounded-xl bg-lavender-50/70 dark:bg-navy-900/50 p-4 cursor-pointer"
            >
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">{item.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(preferences[item.key])}
                onChange={(e) => updatePreferences({ [item.key]: e.target.checked })}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Change Password */}
      <section className="dt-card p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
          <Lock className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          Change Password
        </div>
        <form onSubmit={handlePasswordChange} className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <input
            type="password"
            value={passwords.current}
            onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
            placeholder="Current password"
            className="dt-input"
          />
          <input
            type="password"
            value={passwords.next}
            onChange={(e) => setPasswords({ ...passwords, next: e.target.value })}
            placeholder="New password"
            className="dt-input"
          />
          <input
            type="password"
            value={passwords.confirm}
            onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
            placeholder="Confirm new password"
            className="dt-input"
          />
          {pwMessage && <p className="sm:col-span-3 text-xs text-rose-600 dark:text-rose-400">{pwMessage}</p>}
          <div className="sm:col-span-3 flex justify-end">
            <button type="submit" disabled={pwSaving} className="dt-btn-secondary">
              {pwSaving ? <><Loader2 className="w-4 h-4 animate-spin" /> Updating...</> : 'Update Password'}
            </button>
          </div>
        </form>
      </section>

      {/* Export Data */}
      <section className="dt-card p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
          <Download className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          Export & Backup Your Data
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={handleExportPdf} className="dt-btn-primary">
            <FileText className="w-4 h-4" />
            Export Diary as PDF
          </button>
          <button type="button" onClick={handleExportJson} className="dt-btn-secondary">
            <Download className="w-4 h-4" />
            Export Data as JSON
          </button>
          {preservedLocal?.hasData && (
            <button
              type="button"
              onClick={importLocalData}
              disabled={importingLocal}
              className="dt-btn-secondary"
            >
              {importingLocal ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UploadCloud className="w-4 h-4 text-brand-600" />
              )}
              Import Local Entries ({preservedLocal.entries.length})
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          Exports are generated directly in your browser. Cloud records stay strictly private to your account.
        </p>
      </section>
    </div>
  );
}
