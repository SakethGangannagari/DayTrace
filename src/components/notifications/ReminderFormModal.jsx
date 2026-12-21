import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { CustomDatePicker } from '../ui/CustomDatePicker';
import { CustomTimePicker } from '../ui/CustomTimePicker';

const FREQUENCY_OPTIONS = [
  'Once',
  'Daily',
  'Weekdays',
  'Weekends',
  'Weekly',
  'Monthly',
  'Yearly',
  'Custom days',
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CATEGORY_OPTIONS = [
  { id: 'custom', label: 'Custom' },
  { id: 'diary', label: 'Diary' },
  { id: 'on_this_day', label: 'On This Day' },
  { id: 'tasks', label: 'Tasks' },
];

export function ReminderFormModal({
  open,
  onClose,
  initialReminder = null,
  todayDateStr,
  onSave,
}) {
  const isEditing = Boolean(initialReminder);
  const isBuiltIn = Boolean(initialReminder?.builtIn);

  const [title, setTitle] = useState(initialReminder?.title || '');
  const [description, setDescription] = useState(initialReminder?.description || '');
  const [reminderDate, setReminderDate] = useState(
    initialReminder?.reminderDate || todayDateStr
  );
  const [time, setTime] = useState(initialReminder?.time || '21:00');
  const [frequency, setFrequency] = useState(
    initialReminder?.frequency === 'Sundays'
      ? 'Custom days'
      : initialReminder?.frequency || 'Daily'
  );
  const [customDays, setCustomDays] = useState(() => {
    if (initialReminder?.frequency === 'Sundays') return ['Sun'];
    if (Array.isArray(initialReminder?.customDays) && initialReminder.customDays.length > 0) {
      return initialReminder.customDays;
    }
    return ['Mon', 'Wed', 'Fri'];
  });
  const [category, setCategory] = useState(initialReminder?.category || 'custom');
  const [browserPushEnabled, setBrowserPushEnabled] = useState(
    initialReminder?.browserPushEnabled ?? true
  );
  const [dateValid, setDateValid] = useState(true);
  const [timeValid, setTimeValid] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleDay = (day) => {
    setCustomDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
    setError('');
  };

  const needsDate = ['Once', 'Weekly', 'Monthly', 'Yearly'].includes(frequency);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Reminder title is required.');
      return;
    }
    if (!timeValid || !time) {
      setError('Please select a valid reminder time.');
      return;
    }
    if (frequency === 'Once' && (!dateValid || !reminderDate)) {
      setError('Please choose a valid date for a one-time reminder.');
      return;
    }
    if (needsDate && !dateValid) {
      setError('Please enter a valid date (DD-MM-YYYY).');
      return;
    }
    if (frequency === 'Custom days' && customDays.length === 0) {
      setError('Select at least one day of the week.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        reminderDate: needsDate ? reminderDate : null,
        time,
        frequency,
        customDays: frequency === 'Custom days' ? customDays : [],
        category,
        browserPushEnabled,
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not save reminder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Reminder' : 'New Reminder'}
      subtitle={
        isBuiltIn
          ? 'Customize the schedule and alert preferences for this built-in reminder.'
          : 'Set a schedule to receive timely DayTrace reminders.'
      }
      size="md"
      footer={
        <>
          <button type="button" onClick={onClose} className="dt-btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            form="reminder-modal-form"
            disabled={saving}
            className="dt-btn-primary"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isEditing ? 'Save Changes' : 'Save Reminder'}
          </button>
        </>
      }
    >
      <form id="reminder-modal-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Reminder Title *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setError('');
            }}
            placeholder="e.g. Evening Reflection Check-in"
            className="dt-input"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Description (Optional)
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short message shown when this reminder triggers"
            className="dt-input resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Reminder Time *
            </label>
            <CustomTimePicker
              value={time}
              allowClear={false}
              ariaLabel="Reminder Time"
              onChange={(hhmm) => {
                setTime(hhmm);
                setError('');
              }}
              onValidationChange={(st) => setTimeValid(st.valid)}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Repeat Frequency
            </label>
            <select
              value={frequency}
              onChange={(e) => {
                setFrequency(e.target.value);
                setError('');
              }}
              className="dt-input"
            >
              {FREQUENCY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Date Picker (Once / Weekly / Monthly / Yearly) */}
        {needsDate && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {frequency === 'Once'
                ? 'Reminder Date *'
                : 'Start / Reference Date'}
            </label>
            <CustomDatePicker
              value={reminderDate}
              todayDateStr={todayDateStr}
              allowClear={false}
              ariaLabel="Reminder Date"
              onChange={(iso) => {
                setReminderDate(iso);
                setError('');
              }}
              onValidationChange={(st) => setDateValid(st.valid)}
            />
          </div>
        )}

        {/* Custom Days Multi-Select */}
        {frequency === 'Custom days' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Select Days
            </label>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day) => {
                const active = customDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`rounded-xl py-2 text-xs font-semibold border transition ${
                      active
                        ? 'bg-[#7C3AED] border-[#7C3AED] text-white shadow-sm'
                        : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-[#263247] text-slate-600 dark:text-[#94A3B8] hover:border-[#7C3AED]/50'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Category
            </label>
            <select
              value={category}
              disabled={isBuiltIn}
              onChange={(e) => setCategory(e.target.value)}
              className="dt-input disabled:opacity-60"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-[#263247] bg-slate-50/70 dark:bg-[#111827] px-3.5 py-2.5 cursor-pointer sm:mt-5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Enable browser notification
            </span>
            <input
              type="checkbox"
              checked={browserPushEnabled}
              onChange={(e) => setBrowserPushEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#7C3AED] focus:ring-[#7C3AED]"
            />
          </label>
        </div>
      </form>
    </Modal>
  );
}
