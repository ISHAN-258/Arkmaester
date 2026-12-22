// Sign-in state: a signed token from /api/auth, kept in this browser.
import env from "../config/env.js";
import { getUserId } from "./storage.js";

const TOKEN_KEY = "ark:auth";
const USER_KEY = "ark:auth_user";

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function getAuthUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
}

function base() {
  return env.API_BASE_URL.replace(/\/$/, "");
}

/** Clear this device's cached data so the next load reads the account's data. */
function clearCachedData() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith("ark:") && k !== "ark:uid" && k !== TOKEN_KEY && k !== USER_KEY)
      .forEach((k) => localStorage.removeItem(k));
  } catch {}
}

async function call(path, body) {
  const res = await fetch(`${base()}/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Ark-User": getUserId() },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

function saveSession({ token, user }) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {}
}

export async function signUp(name, email, password) {
  const data = await call("signup", { name, email, password });
  saveSession(data);
  clearCachedData();
  return data.user;
}

export async function logIn(email, password) {
  const data = await call("login", { email, password });
  saveSession(data);
  clearCachedData();
  return data.user;
}

export function logOut() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {}
  clearCachedData();
}

/** Refresh the saved user (name, admin flag) from the server. Logs out if the token is no longer valid. */
export async function refreshMe() {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch(`${base()}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) { logOut(); return null; }
    if (!res.ok) return getAuthUser();
    const { user } = await res.json();
    try { localStorage.setItem(USER_KEY, JSON.stringify(user)); } catch {}
    return user;
  } catch {
    return getAuthUser();
  }
}

/** Fetch with the account token attached. */
export function authFetch(path, opts = {}) {
  const token = getToken();
  return fetch(`${base()}${path}`, { ...opts, headers: { ...(opts.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
}
