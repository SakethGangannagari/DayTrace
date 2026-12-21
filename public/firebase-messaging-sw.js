/* DayTrace Firebase Cloud Messaging Background Service Worker */
/* Public Firebase web config is supplied via query parameters during registration. */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Handle standard Web Push / FCM payloads in background
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'DayTrace', body: event.data.text() } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || 'DayTrace Reminder';
  const options = {
    body: notif.body || data.body || 'Open DayTrace to view your reminder.',
    icon: notif.icon || '/favicon.svg',
    badge: notif.badge || '/favicon.svg',
    data: {
      link: data.link || payload.fcmOptions?.link || '/notifications',
    },
    tag: data.notificationId || data.reminderId || undefined,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Navigate to the right DayTrace route when clicking a background notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = event.notification.data?.link || '/notifications';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
