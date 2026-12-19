/* ChatByKarnav Web Push service worker.
 * Displays only generic notification text; message contents are never included.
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
