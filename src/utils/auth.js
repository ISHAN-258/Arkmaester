import { clearSources } from "./source.js";
// Sign-in state. The session itself is an HttpOnly cookie that no script can read;
// only the name and email are kept here, to draw the account button.
import env from "../config/env.js";
import { getUserId, moveLocalToAccount, syncAll } from "./storage.js";

const USER_KEY = "ark:auth_user";
try { localStorage.removeItem("ark:auth"); } catch {}      // readable token from older versions

export function getAuthUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
}

function base() {
  return env.API_BASE_URL.replace(/\/$/, "");
}

const KEEP = new Set(["ark:uid", USER_KEY, "ark:toured", "ark:join", "ark:theme", "ark:ui", "ark:known", "ark:group"]);
/** Clear this device's cached data so the next load reads the account's data. */
function clearCachedData() {
  clearSources();
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith("ark:") && !KEEP.has(k))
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
  if (!res.ok) throw Object.assign(new Error(data.error || "The server did not answer. Wait a minute and try again."), { needCode: !!data.needCode });
  return data;
}

function saveSession({ user }) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    localStorage.setItem("ark:known", "1");               // someone has an account here: after logging out, show the login, not the first questions
  } catch {}
}

export async function signUp(details) {
  const data = await call("signup", details);
  saveSession(data);
  await takeOver(data.user);
  return data.user;
}

export async function logIn(email, password, code) {
  const data = await call("login", { email, password, code });
  saveSession(data);
  await takeOver(data.user);
  return data.user;
}

/** The login ran out by itself: the work stays here, locked behind the login page, until the same person is back. */
function lockUp() {
  try { const u = getAuthUser(); if (u?.id) localStorage.setItem("ark:held", u.id); localStorage.removeItem(USER_KEY); } catch {}
}
/** Someone logged in: is this the person whose work is kept here? Anyone else must not get it. */
async function takeOver(user) {
  let held = ""; try { held = localStorage.getItem("ark:held") || ""; } catch {}
  if (held && held !== user.id) { const u = localStorage.getItem(USER_KEY); clearCachedData(); localStorage.setItem(USER_KEY, u); }
  await moveLocalToAccount({ same: held === user.id });
  try { localStorage.removeItem("ark:held"); } catch {}
}

function forget() {
  try { localStorage.removeItem(USER_KEY); } catch {}
  clearCachedData();
}

export async function logOut({ everywhere = false } = {}) {
  if (!(await syncAll())) throw new Error("Some work is not saved online yet. Check your internet and try again.");
  await call(everywhere ? "logout-all" : "logout", {});
  forget();
}

export async function savePhoto(image) { const data = await call("photo", { image }); saveSession(data); return data.user; }

export const twoStep = {
  start: (password) => call("twostep/start", { password }),
  enable: (code) => call("twostep/enable", { code }),
  disable: (password, code) => call("twostep/disable", { password, code }),
};
export async function loginActivity() { const r = await authFetch("/auth/activity"); if (!r.ok) throw new Error("Could not load."); return r.json(); }

export const forgotPassword = (email) => call("forgot", { email });
export const resetPassword = (token, password) => call("reset", { token, password });
export async function saveProfile(profile) { const data = await call("profile", profile); saveSession(data); return data.user; }

// The first screen: who is this for, then log in, sign up or skip. Shown until one is chosen on this device.
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
export function needsWelcome() { const u = getAuthUser(); return u ? !u.accountType : !read("ark:start") || !!read("ark:held"); }
export const knownHere = { get: () => !!read("ark:known"), clear: () => write("ark:known", null) };
export const skipWelcome = () => { if (read("ark:held")) clearCachedData(); write("ark:start", "1"); };
export const toured = { get: () => !!read("ark:toured") || !!read("ark:onboarded"), set: () => write("ark:toured", "1") };
export const pendingJoin = { get: () => read("ark:join") || "", set: (code) => write("ark:join", code), clear: () => write("ark:join", null) };
export const isOrgAdmin = () => getAuthUser()?.accountType === "org";

export const changePassword = (password, newPassword) => call("password", { password, newPassword });

export async function deleteAccount(password) {
  await call("delete", { password });
  forget(); knownHere.clear();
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
    if (res.status === 401) { lockUp(); window.location.reload(); return null; }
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
