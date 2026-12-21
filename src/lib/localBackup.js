const LEGACY_STATE_KEY = 'daytrace_state_v1';
const IMPORT_DISMISSED_KEY = 'daytrace_local_import_dismissed_v1';

// Phase 1 built-in sample IDs — excluded automatically so demo data is never imported as user data
const PHASE1_DEMO_ENTRY_IDS = new Set([
  'ent-2026-12-20-1',
  'ent-2026-12-19-1',
  'ent-2026-12-18-1',
  'ent-2026-12-17-1',
  'ent-2026-12-16-1',
  'ent-2026-12-15-1',
  'ent-2026-12-14-1',
  'ent-2025-12-20-1',
  'ent-2025-12-20-2',
  'ent-2024-12-20-1',
  'ent-2023-12-20-1',
  'ent-2025-12-19-1',
  'ent-2024-12-19-1',
  'ent-2024-02-29-1',
  'ent-2026-11-28-1',
  'ent-2026-11-12-1',
  'ent-2026-10-24-1',
  'ent-2026-10-08-1',
  'ent-2026-09-19-1',
  'ent-2026-08-29-1',
  'ent-2026-07-15-1',
  'ent-2026-06-21-1',
  'ent-2026-05-11-1',
  'ent-2026-04-06-1',
  'ent-2026-03-14-1',
  'ent-2026-02-10-1',
  'ent-2026-01-05-1',
]);

const PHASE1_DEMO_TASK_IDS = new Set([
  'task-1',
  'task-2',
  'task-3',
  'task-4',
  'task-5',
  'task-6',
  'task-7',
  'task-8',
  'task-9',
  'task-10',
]);

/**
 * Inspects localStorage for any user-created diary entries or tasks preserved from Phase 1.
 * Strictly ignores untouched hardcoded sample records and the default demo profile.
 */
export function getPreservedLocalUserData() {
  try {
    const raw = localStorage.getItem(LEGACY_STATE_KEY);
    if (!raw) return { entries: [], tasks: [], hasData: false };
    const parsed = JSON.parse(raw);

    const userEntries = (parsed.entries || []).filter(
      (e) => e && e.id && !PHASE1_DEMO_ENTRY_IDS.has(e.id)
    );
    const userTasks = (parsed.tasks || []).filter(
      (t) => t && t.id && !PHASE1_DEMO_TASK_IDS.has(t.id)
    );

    return {
      entries: userEntries,
      tasks: userTasks,
      hasData: userEntries.length > 0 || userTasks.length > 0,
    };
  } catch {
    return { entries: [], tasks: [], hasData: false };
  }
}

export function isLocalImportDismissed() {
  try {
    return localStorage.getItem(IMPORT_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function dismissLocalImportPrompt() {
  try {
    localStorage.setItem(IMPORT_DISMISSED_KEY, 'true');
  } catch {
    // ignore
  }
}

export function clearPreservedLocalUserData() {
  try {
    localStorage.removeItem(LEGACY_STATE_KEY);
    localStorage.removeItem(IMPORT_DISMISSED_KEY);
  } catch {
    // ignore
  }
}
