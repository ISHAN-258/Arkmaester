// ── Persistence: MongoDB Atlas (via API) + localStorage cache ─────────────
import env from "../config/env.js";

const PREFIX = "ark:";
const USE_API = env.USE_API;

// A random id per browser, so each student's data is kept separate in Atlas.
// Used for guests. Once signed in, the account token decides whose data it is.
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

/**
 * Get a value from Atlas (or localStorage fallback / one-time migration).
 */
export async function storageGet(key, fallback) {
  if (USE_API) {
    try {
      const value = await apiGet(key);
      if (value !== null) return value;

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

  if (USE_API) {
    try {
      await apiSet(key, value);
      return true;
    } catch (e) {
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

  if (USE_API) {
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
};
