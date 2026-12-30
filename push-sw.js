/* ChatByKarnav service worker:
 * handles generic Web Push notifications and root-scope offline caching.
 * No message contents or user identifiers are stored in notifications.
 */
const CACHE_NAME = 'chatbykarnav-v5-push-offline';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/lgo.png',
  '/favicon.svg',
  '/assets/cbk-app-icon.svg',
  '/assets/cbk-logo-mark.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(() => caches.match(request)));
});

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) {}
  const title = "ChatByKarnav";
  const body = payload.body === "You have a new message."
    ? payload.body
    : "You have a new notification.";
  const url = typeof payload.url === "string" && payload.url.startsWith("/")
    ? payload.url
    : "/";
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/lgo.png",
    badge: "/lgo.png",
    tag: "cbk-notification",
    data: { url }
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && "focus" in client) {
        await client.focus();
        // Only navigate when the notification points somewhere specific; the generic "/" target
        // must not reload a tab the person is already using.
        if (new URL(target).pathname !== "/" && "navigate" in client) {
          try { await client.navigate(target); } catch (_) { await self.clients.openWindow?.(target); }
        }
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
