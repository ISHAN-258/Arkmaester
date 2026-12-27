// Email + password accounts. No extra packages: Node's crypto does the hashing (scrypt)
// and signs the session (HMAC-SHA256), which lives in a cookie that page scripts cannot read.
import crypto from "node:crypto";
import { promisify } from "node:util";
import { ObjectId } from "mongodb";
import { connectDb, getDb } from "./db.js";

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 30;
const N = 2 ** 16, MAXMEM = 128 * 1024 * 1024;           // about 64 MB of work per guess
export const MAX_PASSWORD = 128;                         // so nobody can keep the server busy with huge ones

const b64 = (buf) => Buffer.from(buf).toString("base64url");

// ── Signing key ─────────────────────────────────────────────────────────────
// AUTH_SECRET if set. Otherwise a random key is made once and kept in the database, so it is
// never derived from anything that was typed, shared or committed.
let key;
export async function sessionKey(db) {
  if (key) return key;
  const s = process.env.AUTH_SECRET?.trim();
  if (s) {
    if (s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
    return (key = s);
  }
  const doc = await (db || getDb()).collection("server_config").findOneAndUpdate(
    { _id: "session-key" }, { $setOnInsert: { value: crypto.randomBytes(48).toString("base64url"), createdAt: new Date() } },
    { upsert: true, returnDocument: "after" }
  );
  if (!doc?.value) throw new Error("No session key");
  return (key = doc.value);
}

// ── Passwords ───────────────────────────────────────────────────────────────
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64, { N, r: 8, p: 1, maxmem: MAXMEM });
  return `scrypt2$${N}$${b64(salt)}$${b64(hash)}`;
}

export const needsRehash = (stored) => !String(stored).startsWith(`scrypt2$${N}$`);

export async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  let n, salt, hash;
  if (parts[0] === "scrypt2" && parts.length === 4) [, n, salt, hash] = parts;
  else if (parts[0] === "scrypt" && parts.length === 3) { [, salt, hash] = parts; n = 16384; }   // accounts made before
  else return false;
  const expected = Buffer.from(hash, "base64url");
  if (expected.length !== 64 || password.length > MAX_PASSWORD) return false;
  const got = await scrypt(password, Buffer.from(salt, "base64url"), 64, { N: Number(n), r: 8, p: 1, maxmem: MAXMEM });
  return crypto.timingSafeEqual(expected, got);
}

let dummy;
/** Same work for an email that has no account, so response time does not reveal which emails exist. */
export async function verifyOrPretend(password, user) {
  if (user) return verifyPassword(password, user.password);
  await verifyPassword(password, (dummy ||= await hashPassword(crypto.randomBytes(12).toString("hex"))));
  return false;
}

const COMMON = new Set("password passw0rd password1 password12 password123 password1234 12345678 123456789 1234567890 11111111 00000000 87654321 qwertyui qwerty123 qwertyuiop asdfghjk iloveyou abcd1234 abc12345 1q2w3e4r admin123 admin1234 welcome1 welcome123 india123 india1234 student123 krishna123 arkmaester arkmaester123".split(" "));
/** Returns what is wrong with a new password, or "". */
export function passwordProblem(password, { email = "", name = "" } = {}) {
  const p = password.toLowerCase();
  if (password.length < 10) return "Password must be at least 10 characters.";
  if (password.length > MAX_PASSWORD) return `Password can be at most ${MAX_PASSWORD} characters.`;
  const mine = [email.split("@")[0], ...name.split(/\s+/)].map((s) => s.toLowerCase()).filter((s) => s.length >= 4);
  if (COMMON.has(p) || COMMON.has(p.replace(/[^a-z0-9]/g, "")) || new Set(p).size < 5 || "01234567890123456789".includes(p)) return "That password is too easy to guess. Try three or four unrelated words.";
  if (mine.some((s) => p.replace(s, "").length < 6)) return "Don't use your own name or email as the password.";
  return "";
}

// ── Sessions ────────────────────────────────────────────────────────────────
// `v` is the account's session version: raising it in the database ends every session at once.
export function signSession({ uid, v = 0 }, secret, days = SESSION_DAYS) {
  const payload = b64(JSON.stringify({ uid, v, exp: Date.now() + days * 864e5 }));
  return `${payload}.${b64(crypto.createHmac("sha256", secret).update(payload).digest())}`;
}

export function readSession(token, secret) {
  const [payload, sig, extra] = String(token || "").split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const a = Buffer.from(sig), b = Buffer.from(b64(crypto.createHmac("sha256", secret).update(payload).digest()));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof d.uid === "string" && d.exp > Date.now() ? d : null;
  } catch { return null; }
}

const secure = () => !!process.env.VERCEL || process.env.NODE_ENV === "production";
const cookieName = () => (secure() ? "__Host-ark_session" : "ark_session");
const cookieOpts = () => ({ httpOnly: true, secure: secure(), sameSite: "lax", path: "/" });

export async function startSession(res, user) {
  const token = signSession({ uid: String(user._id), v: user.sessionVersion || 0 }, await sessionKey());
  res.cookie(cookieName(), token, { ...cookieOpts(), maxAge: SESSION_DAYS * 864e5 });
}
export const endSession = (res) => res.clearCookie(cookieName(), cookieOpts());

function cookie(req, name) {
  for (const part of (req.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}

/** Whose session this is, by its signature alone. Enough for counting requests, never for giving out data. */
export async function sessionUid(req) {
  const token = cookie(req, cookieName());
  if (!token) return "";
  try { await connectDb(); return readSession(token, await sessionKey())?.uid || ""; } catch { return ""; }
}

/** The signed-in user's record, or null. Checked against the database on every request. */
export async function currentUser(req) {
  const token = cookie(req, cookieName());
  if (!token) return null;
  const s = readSession(token, await sessionKey());
  if (!s || !ObjectId.isValid(s.uid)) return null;
  const user = await getDb().collection("users").findOne({ _id: new ObjectId(s.uid) });
  return user && (user.sessionVersion || 0) === s.v ? user : null;
}
