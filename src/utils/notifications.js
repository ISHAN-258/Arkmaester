// ── Browser Notifications ─────────────────────────────────────────────────

export async function requestNotifPermission() {
  if ("Notification" in window && Notification.permission === "default")
    await Notification.requestPermission();
}

export function sendNotif(title, body) {
  if ("Notification" in window && Notification.permission === "granted")
    try { new Notification(title, { body, silent: true }); } catch {}
}

export function getNotifPermission() {
  return "Notification" in window ? Notification.permission : "denied";
}
