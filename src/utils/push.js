// Reminders with the app closed. Switched on by the person, never asked for on opening.
import { authFetch, getAuthUser } from "./auth.js";
import { uiLang } from "../i18n/lang.js";

export const pushAble = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** iPhone: only the installed app may show reminders. */
export const needsInstall = () => /iPhone|iPad/.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches;
const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error("The app is still loading. Try again in a moment.")), 8000))]);
export async function pushOn() { if (!pushAble() || Notification.permission !== "granted") return false; try { return !!(await (await ready()).pushManager.getSubscription()); } catch { return false; } }
const post = (path, body) => authFetch(`/push/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export async function turnPushOn() {
  if (!getAuthUser()) throw new Error("Log in first, so we know what to remind you of.");
  if (needsInstall()) throw new Error("On an iPhone, install the app first: tap Share, then “Add to Home Screen”.");
  if (!pushAble()) throw new Error("This browser cannot get reminders.");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked. Allow them for this site in your browser settings.");
  const reg = await ready(), r = await authFetch("/push/key"), { key } = await r.json(); if (!r.ok) throw new Error("Could not switch it on. Try again.");
  const old = await reg.pushManager.getSubscription();
  const sub = old || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
  const s = await post("on", { sub: sub.toJSON(), lang: uiLang() }); if (!s.ok) throw new Error("Could not switch it on. Try again.");
}
export async function turnPushOff() { const sub = await (await ready()).pushManager.getSubscription(); if (sub) { await post("off", { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); } }
