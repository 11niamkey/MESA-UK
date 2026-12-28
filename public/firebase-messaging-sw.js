// Dedicated Background Push Notifications Service Worker for MESA UK (Firebase Cloud Messaging)
// Delivers notifications even when the screen is locked or the browser/app is closed.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    try {
      const text = event.data ? event.data.text() : '';
      payload = text ? { notification: { title: 'MESA UK', body: text } } : {};
    } catch {
      payload = {};
    }
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || 'MESA UK — New Update';
  const body =
    notif.body ||
    data.body ||
    'You have a new update on MESA UK. Tap to open the app.';
  const targetUrl = data.url || (payload.fcmOptions && payload.fcmOptions.link) || '/';
  const tag = data.tag || notif.tag || 'mesa-uk-push-alert';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      vibrate: [200, 100, 200],
      tag,
      renotify: true,
      requireInteraction: data.requireInteraction === 'true',
      data: {
        url: targetUrl,
        orderId: data.orderId || '',
        type: data.type || 'general',
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if (targetUrl && targetUrl !== '/' && 'navigate' in client) {
            client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
