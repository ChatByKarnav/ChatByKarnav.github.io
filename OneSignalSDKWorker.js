/* ChatByKarnav service worker.
 * OneSignal was removed. This worker keeps the existing offline cache behavior
 * only; it does not subscribe to or send push notifications.
 */
const CACHE_NAME = 'chatbykarnav-v4-branding';
const ASSETS = ['/', '/index.html', '/manifest.json', '/lgo.png', '/favicon.svg', '/assets/cbk-app-icon.svg', '/assets/cbk-logo-mark.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
  ));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(() => caches.match(request)));
});
