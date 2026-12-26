import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch, getAuthUser, isOrgAdmin } from "../utils/auth.js";
import { isHandheld } from "../utils/device.js";
import { sfxWarn } from "../utils/audio.js";
import env from "../config/env.js";

const can = () => env.USE_API && !!getAuthUser() && !isOrgAdmin();

/** Send what this device knows (or nothing) and get what the other one said. null when offline or logged out. */
export async function live(body = {}, opts = {}) {
  if (!can()) return null;
  try { const r = await authFetch("/live", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000), ...opts }); return r.ok ? await r.json() : null; }
  catch { return null; }
}

/** Laptop: tells the phone about the round and hears when the phone is picked up. */
export function useLaptopSide({ mode, running, tl }, onPickup) {
  const [phone, setPhone] = useState(null);
  const left = useRef(tl), told = useRef(false), cb = useRef(onPickup);
  useEffect(() => { left.current = tl; cb.current = onPickup; });

  useEffect(() => {
    if (isHandheld() || !can() || (!running && !told.current)) return;
    told.current = running;
    let over = false, timer, was = null, ups = null;
    const take = (r) => {
      if (over || !r) return;
      const p = r.phone && r.phone.age < 40 && r.phone.state !== "off" ? r.phone : null;
      if (p?.state === "up" && was !== "up" && mode === "focus") sfxWarn();
      if (p && ups !== null && p.count > ups) cb.current?.();
      was = p?.state ?? null; ups = p?.count ?? null;
      setPhone(running ? p : null);
      if (running) timer = setTimeout(async () => { const n = await live(); if (n) take(n); else if (!over) timer = setTimeout(() => take({ phone: null }), 1); }, p ? 5000 : 15000);
    };
    live({ timer: { mode, running, left: left.current } }).then((r) => take(r ?? { phone: null }));
    const bye = () => { if (running) live({ timer: { mode, running: false, left: left.current } }, { keepalive: true }); };
    window.addEventListener("pagehide", bye);
    return () => { over = true; clearTimeout(timer); window.removeEventListener("pagehide", bye); };
  }, [mode, running]);
  return phone;
}

/** Phone, app open on Home or on this page: when a round runs on the laptop, go to the "phone down" screen by itself. */
let closedByHand = false;
export const auto = { go: false, closed() { closedByHand = true; } };
export function usePhoneWait({ page, setPage, ready }) {
  useEffect(() => {
    if (!ready || page !== "home" || !isHandheld() || !can()) return;
    let timer, tries = 0, over = false;
    const look = async () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      const t = (await live())?.timer;
      if (over) return;
      if (t && !t.running) closedByHand = false;                     // that round is over; the next one may start it again
      if (t?.running && t.mode === "focus" && !closedByHand) { auto.go = true; setPage("tracker"); return; }
      if (++tries < 30) timer = setTimeout(look, 8000);               // about four minutes, then only when the app is opened again
    };
    const seen = () => { if (document.visibilityState === "visible") { tries = 0; look(); } };
    look(); document.addEventListener("visibilitychange", seen);
    return () => { over = true; clearTimeout(timer); document.removeEventListener("visibilitychange", seen); };
  }, [page, setPage, ready]);
}

/** Phone, lying on the table: follows the laptop's round and tells it how the phone is doing. */
export function usePhoneSide({ on, state, count }) {
  const [round, setRound] = useState(null);                           // { mode, running, end } of the laptop, or null
  const [, tick] = useState(0);
  const mine = useRef({ state, count });
  useEffect(() => { mine.current = { state, count }; });
  const take = useCallback((r) => {
    const t = r?.timer; if (!t) return;
    setRound((old) => (t.running || old ? { mode: t.mode, running: t.running, left: t.left, end: Date.now() + t.left * 1000 } : null));
  }, []);

  useEffect(() => { if (on) live({ phone: { state, count } }).then(take); }, [on, state, count, take]);
  const running = !!round?.running;
  useEffect(() => {
    if (!on) return;
    const a = setInterval(() => live({ phone: mine.current }).then(take), running ? 12000 : 6000), b = setInterval(() => tick((n) => n + 1), 1000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [on, running, take]);
  useEffect(() => { if (!on) return; return () => { live({ phone: { state: "off", count: 0 } }, { keepalive: true }); setRound(null); }; }, [on]);

  if (!round) return null;
  const left = round.running ? Math.max(0, Math.round((round.end - Date.now()) / 1000)) : round.left;
  return { mode: round.mode, running: round.running && left > 0, left };
}
