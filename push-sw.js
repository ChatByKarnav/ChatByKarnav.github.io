/* ChatByKarnav Web Push service worker — staged, not registered by the app yet.
 * This file is intentionally isolated until the Cloudflare Worker and consent gate
 * are implemented and tested. It contains no provider SDK and no message content.
 */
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
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
