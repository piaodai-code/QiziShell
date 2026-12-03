self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'QiziShell';
  const body = payload.body || '有新消息';
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/apple-touch-icon.png',
    tag: payload.tag || 'qizi',
    data: { url: '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url && 'focus' in client) return client.focus();
    }
    return self.clients.openWindow('/');
  })());
});
