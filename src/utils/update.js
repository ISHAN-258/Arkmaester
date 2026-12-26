// Keeps every open copy (tab or installed app) on the newest version.
// The service worker takes a new version by itself, but browsers only look for one when a page is opened,
// and an installed app can stay open for days. So we also look when it comes back to the front, when the net
// returns, and every half hour. Then the page reloads, but never in the middle of someone's work.
import { useEffect, useState } from "react";
import { registerSW } from "virtual:pwa-register";

const EVT = "ark-update";
let ready = false, going = false, lastLook = 0;

/** A timer is running, the camera is on, something is being made, or text is typed but not sent. */
export function midWork(doc = document) {
  if (doc.querySelector(".timer-pill.running, .engine-progress, .modal-bg, [data-busy='true']")) return true;
  if ([...doc.querySelectorAll("video")].some((v) => v.srcObject)) return true;
  return [...doc.querySelectorAll("textarea, input:not([type]), input[type=text], input[type=email], input[type=password]")].some((i) => i.value.trim() && i.value !== i.defaultValue);
}
export function reloadNow() { if (going) return; going = true; window.location.reload(); }
function whenFree() { if (!ready) return; if (!midWork()) reloadNow(); else window.dispatchEvent(new Event(EVT)); }

export function startUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  const hadOld = !!sw.controller;                            // first visit: nothing old to replace
  sw.addEventListener("controllerchange", () => { if (hadOld) { ready = true; whenFree(); } });
  registerSW({ immediate: true, onNeedReload() {}, onRegisteredSW(_url, reg) {
    if (!reg) return;
    const look = () => { if (ready) return whenFree(); if (navigator.onLine === false || Date.now() - lastLook < 60e3) return; lastLook = Date.now(); reg.update().catch(() => {}); };
    lastLook = Date.now();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") look(); });
    window.addEventListener("online", look);
    setInterval(look, 30 * 60e3);
    setInterval(() => ready && document.visibilityState === "hidden" && !midWork() && reloadNow(), 60e3);
  } });
  // a part of the old version that is no longer on the server: only the new version can continue
  window.addEventListener("vite:preloadError", (e) => {
    const last = Number(sessionStorage.getItem("ark-reload") || 0);
    if (Date.now() - last < 30e3) return;
    e.preventDefault(); sessionStorage.setItem("ark-reload", String(Date.now())); reloadNow();
  });
}

/** True when a new version waits because the person is in the middle of something. */
export function useUpdateReady() {
  const [on, set] = useState(false);
  useEffect(() => { const f = () => set(true); window.addEventListener(EVT, f); return () => window.removeEventListener(EVT, f); }, []);
  return on;
}
