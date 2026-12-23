// Sign-in state. The session itself is an HttpOnly cookie that no script can read;
// only the name and email are kept here, to draw the account button.
import env from "../config/env.js";
import { getUserId } from "./storage.js";

const USER_KEY = "ark:auth_user";
try { localStorage.removeItem("ark:auth"); } catch {}      // readable token from older versions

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
      .filter((k) => k.startsWith("ark:") && k !== "ark:uid" && k !== USER_KEY)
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

function saveSession({ user }) {
  try {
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

function forget() {
  try { localStorage.removeItem(USER_KEY); } catch {}
  clearCachedData();
}

export async function logOut({ everywhere = false } = {}) {
  await call(everywhere ? "logout-all" : "logout", {});
  forget();
}

export const changePassword = (password, newPassword) => call("password", { password, newPassword });

export async function deleteAccount(password) {
  await call("delete", { password });
  forget();
}

export async function downloadMyData() {
  const res = await authFetch("/auth/export");
  if (!res.ok) throw new Error("Could not get your data. Please try again.");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(await res.json(), null, 2)], { type: "application/json" }));
  a.download = "arkmaester-my-data.json"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Refresh the saved user (name, admin flag) from the server. Signs out here if the session has ended. */
export async function refreshMe() {
  if (!getAuthUser()) return null;
  try {
    const res = await authFetch("/auth/me");
    if (res.status === 401) { forget(); return null; }
    if (!res.ok) return getAuthUser();
    const { user } = await res.json();
    saveSession({ user });
    return user;
  } catch {
    return getAuthUser();
  }
}

/** Fetch with the session cookie attached. */
export function authFetch(path, opts = {}) {
  return fetch(`${base()}${path}`, { credentials: "same-origin", ...opts });
}
