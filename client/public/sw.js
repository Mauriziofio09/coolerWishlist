// Only for push notifications. Nothing is cached, so the app is always up to date.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  const { title, body, url } = event.data.json();
  const options = { body, icon: '/icon-192.png', tag: url, data: { url } };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.data.url));
});

async function open(url) {
  const [app] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!app) return self.clients.openWindow(url);
  app.postMessage({ url }); // the app goes there itself, without reloading
  return app.focus();
}
