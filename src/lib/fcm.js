import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { app, firebaseConfig, isFirebaseConfigured } from './firebase';

const VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
const TOKEN_STORAGE_KEY = 'daytrace_fcm_token';

export function isVapidConfigured() {
  return Boolean(VAPID_KEY && !VAPID_KEY.startsWith('your_'));
}

export function getBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function getStoredFcmToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveStoredFcmToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getDeviceLabel() {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
    ? 'Chrome'
    : ua.includes('Firefox/')
    ? 'Firefox'
    : ua.includes('Safari/')
    ? 'Safari'
    : 'Browser';
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac OS')
    ? 'macOS'
    : ua.includes('Android')
    ? 'Android'
    : ua.includes('iPhone') || ua.includes('iPad')
    ? 'iOS'
    : ua.includes('Linux')
    ? 'Linux'
    : 'Device';
  return `${browser} on ${os}`;
}

export async function registerMessagingServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  const params = new URLSearchParams({
    projectId: firebaseConfig.projectId || '',
  });
  return navigator.serviceWorker.register(`/firebase-messaging-sw.js?${params.toString()}`);
}

/**
 * Requests notification permission (only on explicit user click), registers
 * the service worker, and retrieves an FCM device token.
 * Returns { ok, status, token, message }.
 */
export async function enableBrowserPushMessaging() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      status: 'unsupported',
      token: '',
      message: 'Browser notifications are not supported in this browser.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      status: permission,
      token: '',
      message:
        permission === 'denied'
          ? 'Browser permission was blocked. Allow notifications in your browser site settings.'
          : 'Notification permission dismissed. In-app reminders remain active.',
    };
  }

  if (!isFirebaseConfigured || !app) {
    return {
      ok: false,
      status: 'missing_firebase',
      token: '',
      message: 'Firebase web configuration is incomplete.',
    };
  }

  if (!isVapidConfigured()) {
    return {
      ok: false,
      status: 'missing_vapid',
      token: '',
      message:
        'Browser permission granted, but Web Push requires VITE_FIREBASE_VAPID_KEY in .env.local to register a push token.',
    };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return {
      ok: false,
      status: 'unsupported_fcm',
      token: '',
      message: 'This browser context does not support Firebase Cloud Messaging.',
    };
  }

  try {
    const swReg = await registerMessagingServiceWorker();
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: swReg || undefined,
    });
    if (!token) {
      return {
        ok: false,
        status: 'no_token',
        token: '',
        message: 'Could not obtain a push registration token from Firebase.',
      };
    }
    saveStoredFcmToken(token);
    return {
      ok: true,
      status: 'registered',
      token,
      message: 'Push device token registered successfully.',
    };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      token: '',
      message: err?.message || 'Push registration failed.',
    };
  }
}

/**
 * Refreshes an already-granted FCM token silently on login/load (never prompts).
 */
export async function refreshExistingFcmToken() {
  if (
    getBrowserNotificationPermission() !== 'granted' ||
    !isFirebaseConfigured ||
    !app ||
    !isVapidConfigured()
  ) {
    return '';
  }
  const supported = await isSupported().catch(() => false);
  if (!supported) return '';
  try {
    const swReg = await registerMessagingServiceWorker();
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: swReg || undefined,
    });
    if (token) saveStoredFcmToken(token);
    return token || '';
  } catch {
    return '';
  }
}

/**
 * Subscribes to foreground FCM push messages. Returns an unsubscribe fn.
 */
export async function subscribeForegroundMessages(handler) {
  if (!isFirebaseConfigured || !app) return () => {};
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};
  try {
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      handler?.(payload);
    });
  } catch {
    return () => {};
  }
}
