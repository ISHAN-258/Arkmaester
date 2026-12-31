// ── Persistence: MongoDB Atlas (via API) + localStorage cache ─────────────
import env from "../config/env.js";

const PREFIX = "ark:";
// Only accounts are saved online. Without one, everything stays in this browser.
const useApi = () => { try { return env.USE_API && !!localStorage.getItem(PREFIX + "auth_user"); } catch { return false; } };

// A random id per browser, so each student's data is kept separate in Atlas.
// Sent at sign-up, so work saved online by older versions moves into the new account.
const USER_ID_KEY = PREFIX + "uid";
let cachedUserId = null;

export function getUserId() {
  if (cachedUserId) return cachedUserId;
  try {
    cachedUserId = localStorage.getItem(USER_ID_KEY);
  } catch {}
  if (!cachedUserId) {
    cachedUserId =
      globalThis.crypto?.randomUUID?.() ??
      [...globalThis.crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, "0")).join("");
    try {
      localStorage.setItem(USER_ID_KEY, cachedUserId);
    } catch {}
  }
  return cachedUserId;
}

function apiHeaders(extra = {}) {
  const h = { "X-Ark-User": getUserId(), ...extra };
  try {
    if (localStorage.getItem(PREFIX + "auth_user")) h["X-Ark-Account"] = "1";   // the session cookie goes along by itself
  } catch {}
  return h;
}

function apiUrl(key) {
  const base = env.API_BASE_URL.replace(/\/$/, "");
  return `${base}/data/${encodeURIComponent(key)}`;
}

async function apiGet(key) {
  const res = await fetch(apiUrl(key), { headers: apiHeaders() });
  if (!res.ok) throw new Error(`GET ${key} failed: ${res.status}`);
  const { value } = await res.json();
  return value;
}

async function apiSet(key, value) {
  const res = await fetch(apiUrl(key), {
    method: "PUT",
    headers: apiHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ value }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `PUT ${key} failed: ${res.status}`);
  }
}

function hasLocal(key) {
  try {
    return localStorage.getItem(PREFIX + key) !== null;
  } catch {
    return false;
  }
}

function localGet(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function localSet(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (e) {
    console.warn("localStorage set failed:", key, e);
  }
}

/** Lists from two places as one: same id once, days without repeats. */
export function mergeLists(remote, local) {
  if (!Array.isArray(remote) || !Array.isArray(local)) return remote;
  const id = (x) => (x && typeof x === "object" ? x.id : x);
  const seen = new Set(remote.map(id));
  return [...remote, ...local.filter((x) => id(x) !== undefined && !seen.has(id(x)))];
}

// ── Changes that have not reached the account yet ─────────────────────────
// Lists are saved item by item ("todo:<key>"), other values as a whole ("late:<key>" marks one that failed). Both are kept in
// this browser until the account has them: finishing a round without internet, or on two devices at once, loses nothing.
const todoKey = (key) => `todo:${key}`, lateKey = (key) => `late:${key}`;
const idOf = (x) => String(x?.id);

/** Pure: a list with waiting changes put in. */
export function applyTodo(list, todo) {
  if (!todo) return list;
  const by = new Map(Object.entries(todo.set || {})), gone = new Set((todo.remove || []).map(String));
  const kept = (Array.isArray(list) ? list : []).filter((x) => !gone.has(idOf(x))).map((x) => { const n = by.get(idOf(x)); by.delete(idOf(x)); return n || x; });
  return [...kept, ...by.values()];
}
/** Pure: what has to be sent so that `prev` becomes `next`. */
export function listDiff(prev, next) {
  const was = new Map((prev || []).map((x) => [idOf(x), x])), now = new Set((next || []).map(idOf));
  return { set: (next || []).filter((x) => { const o = was.get(idOf(x)); return o !== x && JSON.stringify(o) !== JSON.stringify(x); }), remove: (prev || []).filter((x) => !now.has(idOf(x))).map((x) => x.id) };
}
const lines = {};                                           // one request at a time for each key
export function flush(key) {
  const job = async () => {
    const todo = localGet(todoKey(key), null); if (!todo || !useApi()) return true;
    const all = Object.values(todo.set || {}), set = []; let size = 0;
    for (const x of all) { const n = JSON.stringify(x).length; if (set.length && (size + n > 600_000 || set.length >= 400)) break; set.push(x); size += n; }
    try {
      const res = await fetch(apiUrl(key), { method: "POST", headers: apiHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ set, remove: todo.remove || [] }), keepalive: size < 50_000 });
      if (res.status === 400) console.warn(`[arkmaester] "${key}" was refused`);
      else if (!res.ok) return false;
    } catch { return false; }
    const now = localGet(todoKey(key), {}), left = { ...now.set }; // changed again meanwhile: stays for the next turn
    for (const x of set) if (JSON.stringify(left[idOf(x)]) === JSON.stringify(x)) delete left[idOf(x)];
    const sent = new Set((todo.remove || []).map(String)), remove = (now.remove || []).filter((id) => !sent.has(String(id)));
    if (Object.keys(left).length || remove.length) { localSet(todoKey(key), { set: left, remove }); return job(); }
    try { localStorage.removeItem(PREFIX + todoKey(key)); } catch {}
    return true;
  };
  return (lines[key] = (lines[key] || Promise.resolve()).then(job, job));
}
/** Save a list after a change: only what changed is sent. */
export function saveChanges(key, prev, next) {
  localSet(key, next);
  if (!useApi()) return Promise.resolve(true);
  const { set, remove } = listDiff(prev, next); if (!set.length && !remove.length) return Promise.resolve(true);
  const todo = localGet(todoKey(key), {}), gone = new Set(remove.map(String)), back = new Set(set.map(idOf));
  const items = Object.fromEntries(Object.entries(todo.set || {}).filter(([id]) => !gone.has(id))); for (const x of set) items[idOf(x)] = x;
  localSet(todoKey(key), { set: items, remove: [...(todo.remove || []).filter((id) => !back.has(String(id)) && !gone.has(String(id))), ...remove] });
  return flush(key);
}
/** Send everything that is still waiting. True when nothing is left. */
export async function syncAll() {
  if (!useApi()) return true;
  let ok = true;
  for (const key of Object.values(KEYS)) {
    if (hasLocal(todoKey(key)) && !(await flush(key))) ok = false;
    if (hasLocal(lateKey(key)) && !(await storageSet(key, localGet(key, null)))) ok = false;
  }
  return ok;
}
if (typeof window !== "undefined") {
  window.addEventListener("online", () => void syncAll());
  setInterval(() => { try { if (navigator.onLine !== false && Object.keys(localStorage).some((k) => /^ark:(todo|late):/.test(k))) void syncAll(); } catch {} }, 60e3);
}

/** After logging in or signing up: move what was done in this browser into the account. */
export async function moveLocalToAccount({ same = false } = {}) {
  if (same) { await syncAll(); return; }                      // the login had only run out: the account already has the rest
  for (const key of Object.values(KEYS)) {
    if (!hasLocal(key)) continue;
    try {
      const local = localGet(key, null), remote = await apiGet(key), next = remote === null ? local : mergeLists(remote, local);
      if (JSON.stringify(next) !== JSON.stringify(remote)) await apiSet(key, next);
      localStorage.removeItem(PREFIX + key);
    } catch (e) { console.warn(`[arkmaester] "${key}" could not be moved yet:`, e.message); }
  }
}

/**
 * Get a value from Atlas (or localStorage fallback / one-time migration).
 */
export async function storageGet(key, fallback) {
  if (useApi()) {
    try {
      let value = await apiGet(key);
      if (hasLocal(lateKey(key))) {                            // this device is ahead: a save had failed
        const mine = localGet(key, null);
        value = Array.isArray(mine) && Array.isArray(value) ? mergeLists(mine, value) : mine ?? value;
        void storageSet(key, value);
      }
      const todo = localGet(todoKey(key), null);
      if (todo) { value = applyTodo(value ?? [], todo); void flush(key); }
      if (value !== null) { localSet(key, value); return value; }

      // One-time: push existing browser data up to Atlas
      if (hasLocal(key)) {
        const local = localGet(key, fallback);
        await apiSet(key, local);
        if (import.meta.env.DEV) {
          console.info(`[arkmaester] Migrated "${key}" from localStorage → Atlas`);
        }
        return local;
      }
      return fallback;
    } catch (e) {
      console.warn("storageGet API failed, using localStorage:", key, e.message);
    }
  }
  return localGet(key, fallback);
}

/**
 * Save to Atlas (and mirror in localStorage as offline cache).
 * Never throws: the value is always kept in localStorage, so a failed
 * upload only means the cloud copy is behind. Returns true if Atlas saved it.
 */
export async function storageSet(key, value) {
  localSet(key, value);

  if (useApi()) {
    try {
      await apiSet(key, value);
      try { localStorage.removeItem(PREFIX + lateKey(key)); } catch {}
      return true;
    } catch (e) {
      localSet(lateKey(key), 1);
      console.warn(`[arkmaester] Saved "${key}" on this device only (cloud save failed):`, e.message);
      return false;
    }
  }
  return true;
}

export async function storageDelete(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {}

  if (useApi()) {
    try {
      await apiSet(key, null);
    } catch (e) {
      console.warn(`[arkmaester] Cloud delete of "${key}" failed:`, e.message);
    }
  }
}

export function storageClear() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {}
}

export const KEYS = {
  TASKS:           "tasks",
  SUBJECTS:        "subjects",
  SESSION_LOG:     "sessions",
  STUDIED_DAYS:    "studied_days",
  POMO_MINS:       "pomo_mins",
  THEME:           "theme",
  SOUND:           "sound",
  DAILY_GOAL:      "daily_goal",
  WEEKLY_GOAL:     "weekly_goal",
  DISTRACTION_LOG: "distractions",
  TOMORROW_PLAN:   "tomorrow_plan",
  ONBOARDED:       "onboarded",
  USERNAME:        "username",
  CARDS:           "cards",
  REVIEW_LOG:      "review_log",
  QUIZ_LOG:        "quiz_log",
  GUIDED:          "guided",
  EXAMS:           "exams",
  ROUND_NOTES:     "round_notes",
  TRACKER_LOG:     "tracker_log",
  NOTES_STUDENT:   "notes_student",
  NOTES_OFFICE:    "notes_office",
  NOTES_MEETING:   "notes_meeting",
  CHAT:            "chat",
};
