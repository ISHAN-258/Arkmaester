// Reminders while the app is closed (loaded into the service worker, see vite.config.js)
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* no text */ }
  e.waitUntil(self.registration.showNotification(d.title || "ARKMaester", { body: d.body || "", icon: "/am5-192.png", badge: "/am5-192.png", tag: "ark-reminder", data: { url: d.url || "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", self.location.origin); if (url.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((all) => { const c = all[0]; if (!c) return self.clients.openWindow(url.href); c.postMessage({ go: url.searchParams.get("go") }); return c.focus(); }));
});
