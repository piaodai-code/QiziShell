self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function agentFromPayload(payload) {
  if (payload && payload.agentId) return String(payload.agentId);
  const tag = String(payload?.tag || '');
  const match = /^agent:([^:]+):/.exec(tag);
  return match ? match[1] : '';
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'QiziShell';
  const body = payload.body || '有新消息';
  const agentId = agentFromPayload(payload);
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/apple-touch-icon.png',
    tag: payload.tag || agentId || 'qizi',
    data: {
      agentId,
      url: agentId ? `/?agent=${encodeURIComponent(agentId)}` : '/',
    },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const agentId = String(event.notification?.data?.agentId || '');
  const url = event.notification?.data?.url || (agentId ? `/?agent=${encodeURIComponent(agentId)}` : '/');
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.length) {
      await Promise.all(windows.map((client) => client.postMessage({ type: 'open-agent', agentId })));
      const visible = windows.find((client) => client.visibilityState === 'visible') || windows[0];
      if (visible.focus) await visible.focus();
      return;
    }
    await self.clients.openWindow(url);
  })());
});
