import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  isFirebaseConfigured,
  missingFirebaseKeys,
} from '../lib/firebase';
import {
  DEFAULT_USER_PREFERENCES,
  addReminderApi,
  addTaskApi,
  createNotificationApi,
  deleteEntryApi,
  deleteNotificationApi,
  deleteReminderApi,
  deleteTaskApi,
  fetchBootstrapApi,
  fetchNotificationsApi,
  fetchRemindersApi,
  importLocalDataApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  registerPushTokenApi,
  saveEntryApi,
  snoozeNotificationApi,
  testReminderApi,
  toggleFavoriteApi,
  updatePreferencesApi,
  updateProfileApi,
  updateReminderApi,
  updateTaskApi,
} from '../lib/apiService';
import {
  getDeviceLabel,
  refreshExistingFcmToken,
  subscribeForegroundMessages,
} from '../lib/fcm';
import {
  clearPreservedLocalUserData,
  dismissLocalImportPrompt,
  getPreservedLocalUserData,
  isLocalImportDismissed,
} from '../lib/localBackup';
import { getTodayDateStr } from '../lib/dateUtils';

const AppContext = createContext(null);

function friendlyAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing sign-in.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-in popup. Please allow popups for this site and retry.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/requires-recent-login':
      return 'For security, please sign out and sign back in before completing this action.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Auth. Add localhost/127.0.0.1 in Firebase Console → Authentication → Settings → Authorized domains.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

export function AppProvider({ children }) {
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [dataLoading, setDataLoading] = useState(false);

  const [userProfile, setUserProfile] = useState(null);
  const [preferences, setPreferences] = useState(DEFAULT_USER_PREFERENCES);
  const [entries, setEntries] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [toasts, setToasts] = useState([]);

  const [preservedLocal, setPreservedLocal] = useState(() => getPreservedLocalUserData());
  const [importPromptDismissed, setImportPromptDismissed] = useState(() =>
    isLocalImportDismissed()
  );
  const [importingLocal, setImportingLocal] = useState(false);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState('');
  const [verificationEmail, setVerificationEmail] = useState('');
  const unverifiedUserRef = useRef(null);
  const pendingRegisterNameRef = useRef('');
  const clearAccessDenied = useCallback(() => {
    setAccessDeniedMessage('');
    setVerificationEmail('');
    unverifiedUserRef.current = null;
  }, []);

  const resetInMemoryState = useCallback(() => {
    setUserProfile(null);
    setPreferences(DEFAULT_USER_PREFERENCES);
    setEntries([]);
    setTasks([]);
    setReminders([]);
    setNotifications([]);
    setDataLoading(false);
  }, []);

  const addToast = useCallback((message, type = 'success', options = {}) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const duration = options.duration ?? (options.action ? 5500 : 3800);
    setToasts((prev) => [...prev.slice(-3), { id, message, type, action: options.action || null }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadWorkspace = useCallback(
    async (fbUser, preferredName = '') => {
      setDataLoading(true);
      try {
        const data = await fetchBootstrapApi(preferredName);
        if (data.user) setUserProfile(data.user);
        if (data.preferences) {
          setPreferences({ ...DEFAULT_USER_PREFERENCES, ...data.preferences });
        }
        setEntries(Array.isArray(data.entries) ? data.entries : []);
        setTasks(Array.isArray(data.tasks) ? data.tasks : []);
        setReminders(Array.isArray(data.reminders) ? data.reminders : []);
        setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      } catch (err) {
        if (err?.status === 403) {
          if (err?.code === 'EMAIL_NOT_VERIFIED') {
            const msg = 'Please verify your email address before accessing DayTrace.';
            unverifiedUserRef.current = fbUser;
            setVerificationEmail(fbUser.email || '');
            setAccessDeniedMessage(msg);
            resetInMemoryState();
            setAuthUser(null);
            // Keep unverified user strictly out of app state; do not call signOut until they resend or retry
            return { denied: true, code: 'EMAIL_NOT_VERIFIED', message: msg };
          }
          const deniedMsg = 'Access denied. Please contact the administrator';
          unverifiedUserRef.current = null;
          setVerificationEmail('');
          setAccessDeniedMessage(deniedMsg);
          resetInMemoryState();
          setAuthUser(null);
          if (auth) await signOut(auth).catch(() => {});
          return { denied: true, code: 'ACCESS_DENIED', message: deniedMsg };
        }
        addToast(
          err?.message || 'Could not reach the DayTrace MySQL backend on port 5000.',
          'error'
        );
        // Keep minimal display profile from Firebase Auth so header doesn't break
        setUserProfile((prev) =>
          prev || {
            id: fbUser.uid,
            name: preferredName || fbUser.displayName || fbUser.email?.split('@')[0] || 'DayTrace User',
            email: fbUser.email || '',
            avatarUrl: fbUser.photoURL || '',
            timezone: DEFAULT_USER_PREFERENCES.timezone,
            isAdmin: false,
          }
        );
      } finally {
        setDataLoading(false);
      }
      return { denied: false };
    },
    [addToast, resetInMemoryState]
  );

  // Firebase Auth listener -> fetches user's isolated MySQL workspace
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return undefined;
    }

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setAuthUser(null);
        resetInMemoryState();
        setAuthLoading(false);
        return;
      }

      setAccessDeniedMessage('');
      setAuthLoading(true);
      const preferredName = pendingRegisterNameRef.current;
      pendingRegisterNameRef.current = '';
      const res = await loadWorkspace(fbUser, preferredName);
      if (!res?.denied) {
        setAuthUser(fbUser);
      }
      setAuthLoading(false);
    });

    return () => unsubAuth();
  }, [loadWorkspace, resetInMemoryState]);

  // Lightweight periodic notification polling (keeps cron-generated alerts live across devices)
  useEffect(() => {
    if (!authUser) return undefined;
    const id = setInterval(async () => {
      try {
        const list = await fetchNotificationsApi();
        setNotifications(list);
      } catch {
        // Silent retry next tick
      }
    }, 60_000);
    return () => clearInterval(id);
  }, [authUser]);

  // === Auth Actions (Invite-Only Firebase Authentication; public registration disabled) ===
  const login = useCallback(async (email, password) => {
    if (!auth) throw new Error('Firebase is not configured yet. Please check .env.local.');
    setAccessDeniedMessage('');
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await cred.user.reload().catch(() => {});
      await cred.user.getIdToken(true).catch(() => {});
      const res = await loadWorkspace(cred.user);
      if (res?.denied) {
        throw new Error(res.message || 'Access denied. Please contact the administrator');
      }
      addToast(`Welcome back${cred.user.displayName ? `, ${cred.user.displayName.split(' ')[0]}` : ''}.`);
      return cred.user;
    } catch (err) {
      if (
        err?.message === 'Access denied. Please contact the administrator' ||
        err?.message === 'Please verify your email address before accessing DayTrace.'
      ) {
        throw err;
      }
      throw new Error(friendlyAuthError(err));
    }
  }, [addToast, loadWorkspace]);

  const loginWithGoogle = useCallback(async () => {
    if (!auth || !googleProvider) {
      throw new Error('Firebase is not configured yet. Please check .env.local.');
    }
    setAccessDeniedMessage('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const res = await loadWorkspace(cred.user);
      if (res?.denied) {
        throw new Error(res.message || 'Access denied. Please contact the administrator');
      }
      addToast(`Signed in as ${cred.user.displayName || cred.user.email}.`);
      return cred.user;
    } catch (err) {
      if (err?.message === 'Access denied. Please contact the administrator') {
        throw err;
      }
      throw new Error(friendlyAuthError(err));
    }
  }, [addToast, loadWorkspace]);

  const resetPassword = useCallback(async (email) => {
    if (!auth) throw new Error('Firebase is not configured yet. Please check .env.local.');
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const targetUser = unverifiedUserRef.current || auth?.currentUser;
    if (!targetUser) {
      throw new Error('Please sign in first to send a verification email.');
    }
    try {
      await sendEmailVerification(targetUser);
      addToast(`Verification email sent to ${targetUser.email}. Check your inbox and spam folder.`);
      return true;
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    }
  }, [addToast]);

  const logout = useCallback(async () => {
    unverifiedUserRef.current = null;
    setVerificationEmail('');
    setAccessDeniedMessage('');
    if (auth) await signOut(auth);
    setAuthUser(null);
    resetInMemoryState();
    addToast('Signed out safely.', 'info');
  }, [addToast, resetInMemoryState]);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    if (!auth?.currentUser) throw new Error('You must be signed in.');
    const providerIds = auth.currentUser.providerData.map((p) => p.providerId);
    if (!providerIds.includes('password')) {
      throw new Error('Password change is only available for email/password accounts.');
    }
    try {
      const credential = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, newPassword);
      addToast('Password updated successfully.');
    } catch (err) {
      throw new Error(friendlyAuthError(err));
    }
  }, [addToast]);

  // === Profile & Preferences (MySQL) ===
  const updateProfile = useCallback(async (updates) => {
    if (!authUser) return;
    try {
      if (updates.name && auth?.currentUser) {
        await updateAuthProfile(auth.currentUser, { displayName: updates.name.trim() });
      }
      const updated = await updateProfileApi(updates);
      setUserProfile(updated);
      addToast('Profile updated.');
    } catch (err) {
      addToast(err?.message || 'Could not update profile.', 'error');
    }
  }, [authUser, addToast]);

  const updatePreferences = useCallback(async (updates) => {
    if (!authUser) return;
    const optimistic = { ...preferences, ...updates };
    setPreferences(optimistic);
    try {
      const saved = await updatePreferencesApi(updates);
      setPreferences(saved);
    } catch (err) {
      addToast(err?.message || 'Could not save preferences.', 'error');
    }
  }, [authUser, preferences, addToast]);

  // === Diary Entries CRUD (MySQL) ===
  const saveEntry = useCallback(async (entryData) => {
    if (!authUser) throw new Error('You must be signed in to save entries.');
    try {
      const saved = await saveEntryApi(entryData);
      setEntries((prev) => {
        const exists = prev.some((e) => e.id === saved.id);
        const next = exists
          ? prev.map((e) => (e.id === saved.id ? saved : e))
          : [saved, ...prev];
        return next.sort((a, b) => {
          if (b.date !== a.date) return b.date.localeCompare(a.date);
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        });
      });
      return saved.id;
    } catch (err) {
      addToast(err?.message || 'Failed to save diary entry to MySQL.', 'error');
      throw err;
    }
  }, [authUser, addToast]);

  const deleteEntry = useCallback(async (entryId) => {
    if (!authUser) return;
    try {
      await deleteEntryApi(entryId);
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      addToast('Diary entry deleted.', 'info');
    } catch (err) {
      addToast(err?.message || 'Failed to delete entry.', 'error');
    }
  }, [authUser, addToast]);

  const toggleFavorite = useCallback(async (entryId) => {
    if (!authUser) return;
    const target = entries.find((e) => e.id === entryId);
    if (!target) return;
    const nextVal = !target.isFavorite;
    setEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, isFavorite: nextVal } : e)));
    try {
      await toggleFavoriteApi(entryId, nextVal);
    } catch (err) {
      setEntries((prev) => prev.map((e) => (e.id === entryId ? { ...e, isFavorite: !nextVal } : e)));
      addToast(err?.message || 'Could not update favourite status.', 'error');
    }
  }, [authUser, entries, addToast]);

  // === Tasks CRUD (MySQL) ===
  const addTask = useCallback(async (taskData) => {
    if (!authUser) return null;
    try {
      const created = await addTaskApi(taskData);
      setTasks((prev) => [created, ...prev]);
      addToast('Task added to Work Tracker.');
      return created;
    } catch (err) {
      addToast(err?.message || 'Failed to add task.', 'error');
      return null;
    }
  }, [authUser, addToast]);

  const updateTask = useCallback(async (taskId, updates, options = {}) => {
    if (!authUser) return null;
    const previous = tasks.find((t) => t.id === taskId);
    if (!previous) return null;

    // Client-side optimistic sync mirrors backend rules so metrics update instantaneously
    let nextStatus = previous.status;
    let nextProgress = previous.progressPercentage ?? null;
    const hasStatus = updates.status !== undefined;
    const hasProgress = updates.progressPercentage !== undefined;

    if (hasProgress && !hasStatus) {
      nextProgress = updates.progressPercentage;
      if (nextProgress === 0) nextStatus = 'pending';
      else if (nextProgress === 100) nextStatus = 'completed';
      else if (nextProgress !== null) nextStatus = 'in_progress';
    } else if (hasStatus && !hasProgress) {
      nextStatus = updates.status;
      if (nextStatus === 'completed') nextProgress = 100;
      else if (nextStatus === 'pending') nextProgress = 0;
    } else if (hasStatus && hasProgress) {
      nextStatus = updates.status;
      nextProgress = updates.progressPercentage;
      if (nextStatus === 'completed') nextProgress = 100;
      else if (nextStatus === 'pending') nextProgress = 0;
    }

    const optimistic = {
      ...previous,
      ...updates,
      status: nextStatus,
      progressPercentage: nextProgress,
      completedAt:
        nextStatus === 'completed'
          ? previous.completedAt || new Date().toISOString()
          : null,
    };

    setTasks((prev) => prev.map((t) => (t.id === taskId ? optimistic : t)));

    try {
      const saved = await updateTaskApi(taskId, updates);
      setTasks((prev) => prev.map((t) => (t.id === taskId ? saved : t)));

      if (options.toastMessage) {
        addToast(options.toastMessage, 'success', options.allowUndo
          ? {
              action: {
                label: 'Undo',
                onClick: async () => {
                  try {
                    const reverted = await updateTaskApi(taskId, {
                      status: previous.status,
                      progressPercentage: previous.progressPercentage,
                    });
                    setTasks((prev) => prev.map((t) => (t.id === taskId ? reverted : t)));
                    addToast('Task change undone.', 'info');
                  } catch (err) {
                    addToast(err?.message || 'Could not undo change.', 'error');
                  }
                },
              },
            }
          : {});
      }
      return saved;
    } catch (err) {
      // Automatic rollback if MySQL update fails
      setTasks((prev) => prev.map((t) => (t.id === taskId ? previous : t)));
      addToast(err?.message || 'Failed to update task. Changes rolled back.', 'error');
      return null;
    }
  }, [authUser, tasks, addToast]);

  const deleteTask = useCallback(async (taskId) => {
    if (!authUser) return;
    try {
      await deleteTaskApi(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      setReminders((prev) => prev.filter((r) => r.taskId !== taskId));
      addToast('Task removed.', 'info');
    } catch (err) {
      addToast(err?.message || 'Failed to delete task.', 'error');
    }
  }, [authUser, addToast]);

  // === Reminders CRUD (MySQL) ===
  const addReminder = useCallback(async (reminderData) => {
    if (!authUser) return null;
    const created = await addReminderApi(reminderData);
    setReminders((prev) => [...prev, created]);
    addToast('Reminder scheduled.');
    return created;
  }, [authUser, addToast]);

  const updateReminder = useCallback(async (id, updates) => {
    if (!authUser) return null;
    try {
      const updated = await updateReminderApi(id, updates);
      setReminders((prev) => prev.map((r) => (r.id === id ? updated : r)));
      return updated;
    } catch (err) {
      addToast(err?.message || 'Failed to update reminder.', 'error');
      throw err;
    }
  }, [authUser, addToast]);

  const deleteReminder = useCallback(async (id) => {
    if (!authUser) return;
    try {
      await deleteReminderApi(id);
      setReminders((prev) => prev.filter((r) => r.id !== id));
      addToast('Reminder deleted.', 'info');
    } catch (err) {
      addToast(err?.message || 'Failed to delete reminder.', 'error');
    }
  }, [authUser, addToast]);

  // === Notifications CRUD (MySQL with UNIQUE dedupe_key) ===
  const pushNotification = useCallback(async (notif) => {
    if (!authUser) return false;
    try {
      const res = await createNotificationApi(notif);
      if (res.created && res.notification) {
        setNotifications((prev) => [res.notification, ...prev]);
        return true;
      }
      return false;
    } catch (err) {
      addToast(err?.message || 'Failed to deliver notification.', 'error');
      return false;
    }
  }, [authUser, addToast]);

  const markNotificationRead = useCallback(async (id) => {
    if (!authUser) return;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try {
      await markNotificationReadApi(id);
    } catch {
      // ignore
    }
  }, [authUser]);

  const markAllNotificationsRead = useCallback(async () => {
    if (!authUser) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await markAllNotificationsReadApi();
      addToast('All notifications marked as read.');
    } catch (err) {
      addToast(err?.message || 'Failed to update notifications.', 'error');
    }
  }, [authUser, addToast]);

  const deleteNotification = useCallback(async (id) => {
    if (!authUser) return;
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await deleteNotificationApi(id);
    } catch {
      // ignore
    }
  }, [authUser]);

  // === Optional Local-to-MySQL Import ===
  const importLocalData = useCallback(async () => {
    if (!authUser || !preservedLocal.hasData) return;
    setImportingLocal(true);
    try {
      const { importedEntries, importedTasks } = await importLocalDataApi(preservedLocal);
      clearPreservedLocalUserData();
      setPreservedLocal({ entries: [], tasks: [], hasData: false });
      setImportPromptDismissed(true);
      await loadWorkspace(authUser);
      addToast(
        `Imported ${importedEntries} ${importedEntries === 1 ? 'entry' : 'entries'} and ${importedTasks} ${importedTasks === 1 ? 'task' : 'tasks'} into MySQL.`
      );
    } catch (err) {
      addToast(err?.message || 'Import failed. Your local data is still preserved.', 'error');
    } finally {
      setImportingLocal(false);
    }
  }, [authUser, preservedLocal, addToast, loadWorkspace]);

  const dismissLocalImport = useCallback(() => {
    dismissLocalImportPrompt();
    setImportPromptDismissed(true);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!authUser) return;
    try {
      const [notifs, rems] = await Promise.all([
        fetchNotificationsApi(),
        fetchRemindersApi(),
      ]);
      if (Array.isArray(notifs)) setNotifications(notifs);
      if (Array.isArray(rems)) setReminders(rems);
    } catch {
      // silent background refresh failure
    }
  }, [authUser]);

  const snoozeNotification = useCallback(async (id, minutes) => {
    if (!authUser) return;
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await snoozeNotificationApi(id, minutes);
      addToast(`Snoozed for ${minutes} minutes.`, 'info');
    } catch (err) {
      await refreshNotifications();
      addToast(err?.message || 'Could not snooze notification.', 'error');
    }
  }, [authUser, addToast, refreshNotifications]);

  const triggerTestReminder = useCallback(async (id) => {
    if (!authUser) return null;
    try {
      const res = await testReminderApi(id);
      if (res?.notification) {
        setNotifications((prev) => [res.notification, ...prev]);
      }
      return res;
    } catch (err) {
      addToast(err?.message || 'Could not send test notification.', 'error');
      return null;
    }
  }, [authUser, addToast]);

  // Live poll notifications & reminders every 25s while signed in so server scheduler triggers appear automatically
  useEffect(() => {
    if (!authUser) return undefined;
    const id = setInterval(() => {
      refreshNotifications();
    }, 25_000);
    return () => clearInterval(id);
  }, [authUser, refreshNotifications]);

  // Silently refresh already-granted FCM token & listen for foreground push messages
  useEffect(() => {
    if (!authUser) return undefined;
    refreshExistingFcmToken()
      .then((token) => {
        if (token) {
          registerPushTokenApi(token, getDeviceLabel()).catch(() => {});
        }
      })
      .catch(() => {});

    let unsub = () => {};
    subscribeForegroundMessages((payload) => {
      const title = payload?.notification?.title || 'DayTrace Reminder';
      const body = payload?.notification?.body || '';
      addToast(body ? `${title} — ${body}` : title, 'info');
      refreshNotifications();
    }).then((fn) => {
      if (typeof fn === 'function') unsub = fn;
    });

    return () => {
      unsub?.();
    };
  }, [authUser, addToast, refreshNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Live local date in Asia/Kolkata (auto-rolls at 12:00 AM IST without page refresh!)
  const [todayDateStr, setTodayDateStr] = useState(() =>
    getTodayDateStr(DEFAULT_USER_PREFERENCES.timezone)
  );

  useEffect(() => {
    const syncToday = () => {
      const next = getTodayDateStr(preferences.timezone);
      setTodayDateStr((prev) => (prev === next ? prev : next));
    };
    syncToday();
    const id = setInterval(syncToday, 15_000);
    return () => clearInterval(id);
  }, [preferences.timezone]);

  const value = {
    isFirebaseConfigured,
    missingFirebaseKeys,
    isAuthenticated: Boolean(authUser),
    authLoading,
    dataLoading,
    authUser,
    user: userProfile,
    preferences,
    entries,
    tasks,
    reminders,
    notifications,
    unreadCount,
    todayDateStr,
    toasts,
    preservedLocal,
    importPromptDismissed,
    importingLocal,
    addToast,
    dismissToast,
    login,
    loginWithGoogle,
    resetPassword,
    logout,
    isAdmin: Boolean(userProfile?.isAdmin),
    accessDeniedMessage,
    verificationEmail,
    resendVerificationEmail,
    clearAccessDenied,
    changePassword,
    updateProfile,
    updatePreferences,
    saveEntry,
    deleteEntry,
    toggleFavorite,
    addTask,
    updateTask,
    deleteTask,
    addReminder,
    updateReminder,
    deleteReminder,
    pushNotification,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    snoozeNotification,
    triggerTestReminder,
    refreshNotifications,
    importLocalData,
    dismissLocalImport,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
