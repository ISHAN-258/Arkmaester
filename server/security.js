// Shared protection for every API route: who is calling, how often, and from where.
import crypto from "node:crypto";
import { connectDb } from "./db.js";

const onVercel = () => !!process.env.VERCEL;

/** The caller's address. Vercel writes these headers itself, so a visitor cannot fake them there. */
export function clientIp(req) {
  if (onVercel()) {
    const ip = req.get("x-real-ip") || (req.get("x-vercel-forwarded-for") || "").split(",")[0];
    if (ip) return ip.trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

// ── Rate limits ─────────────────────────────────────────────────────────────
// Counted in MongoDB, because each serverless instance has its own memory. If the
// database is slow or down, the instance's own counter takes over.
const local = new Map();
function countLocal(id, expireAt) {
  const now = Date.now();
  if (local.size > 5000) for (const [k, v] of local) if (v.expireAt < now) local.delete(k);
  const hit = local.get(id) || { n: 0, expireAt };
  hit.n++; local.set(id, hit);
  return hit.n;
}

async function countShared(id, expireAt) {
  const db = await connectDb();
  const doc = await db.collection("ratelimits").findOneAndUpdate(
    { _id: id }, { $inc: { n: 1 }, $setOnInsert: { expireAt: new Date(expireAt) } },
    { upsert: true, returnDocument: "after" }
  );
  return doc?.n ?? 1;
}

const within = (p, ms) => {
  let t;
  return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error("slow")), ms); })]).finally(() => clearTimeout(t));
};

// addresses and emails are stored only as a hash
const idOf = (name, key, slot) => `${name}:${crypto.createHash("sha256").update(`${name}|${key}`).digest("base64url").slice(0, 24)}:${slot}`;
/** Count one hit. Returns seconds to wait when over the limit, otherwise 0. */
export async function hit(name, key, max, windowMs, { shared = true } = {}) {
  const now = Date.now(), slot = Math.floor(now / windowMs), expireAt = (slot + 1) * windowMs, id = idOf(name, key, slot);
  let n = countLocal(id, expireAt);
  if (shared && n <= max) n = Math.max(n, await within(countShared(id, expireAt), 2500).catch(() => 0));
  return n > max ? Math.max(1, Math.ceil((expireAt - now) / 1000)) : 0;
}

// ── So many a day ───────────────────────────────────────────────────────────
// A day ends at midnight in India. A try that failed is given back, so only what the person really got is counted.
const DAY = 864e5, IST = 5.5 * 36e5;
export const daily = {
  id: (name, key, now = Date.now()) => { const slot = Math.floor((now + IST) / DAY); return { id: idOf(name, key, `d${slot}`), expireAt: (slot + 1) * DAY - IST }; },
  /** Takes one of today's `max`. Returns how many are left afterwards, or -1 when there was none. */
  async take(name, key, max) {
    const { id, expireAt } = this.id(name, key); let n = countLocal(id, expireAt);
    n = Math.max(n, await within(countShared(id, expireAt), 2500).catch(() => 0));
    if (n > max) { await this.back(name, key); return -1; }
    return max - n;
  },
  async back(name, key) {
    const { id } = this.id(name, key), l = local.get(id); if (l) l.n = Math.max(0, l.n - 1);
    await within(connectDb().then((db) => db.collection("ratelimits").updateOne({ _id: id, n: { $gt: 0 } }, { $inc: { n: -1 } })), 2500).catch(() => {});
  },
  async left(name, key, max) {
    const { id } = this.id(name, key), here = local.get(id)?.n || 0;
    const doc = await within(connectDb().then((db) => db.collection("ratelimits").findOne({ _id: id })), 2500).catch(() => null);
    return Math.max(0, max - Math.max(here, doc?.n || 0));
  },
};

/**
 * `who`: names the signed-in person ("" for a guest). Each person then has their own allowance, because a hostel's
 * WiFi or a mobile network puts many people behind one address. The address as a whole may use `crowd` times as much.
 */
export function limit(name, max, windowMs, { who, crowd = 5, ...opts } = {}) {
  return async (req, res, next) => {
    try {
      const uid = who ? await who(req) : "";
      const wait = (await hit(name, uid ? `u:${uid}` : clientIp(req), max, windowMs, opts))
        || (uid ? await hit(`${name}-crowd`, clientIp(req), max * crowd, windowMs, opts) : 0);
      if (!wait) return next();
      res.set("Retry-After", String(wait));
      res.status(429).json({ error: opts.message || "Too many requests. Please wait a little and try again." });
    } catch (e) { next(e); }
  };
}

// ── Requests from other websites ────────────────────────────────────────────
const extraOrigins = () => (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);

export function originAllowed(req, origin) {
  if (extraOrigins().includes(origin)) return true;
  let host;
  try { host = new URL(origin).host; } catch { return false; }
  if (host === req.get("host") || (onVercel() && host === req.get("x-forwarded-host"))) return true;
  return !onVercel() && /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(host);
}

/** Other sites may not call this API with a visitor's browser (CSRF, and use of our AI quota). */
export function sameSiteOnly(req, res, next) {
  const origin = req.get("origin");
  if (origin) {
    if (!originAllowed(req, origin)) return res.status(403).json({ error: "This API only answers its own website." });
    if (extraOrigins().includes(origin)) {
      res.set({ "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true", "Access-Control-Allow-Headers": "Content-Type, X-Ark-User, X-Ark-Account", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE", Vary: "Origin" });
      if (req.method === "OPTIONS") return res.sendStatus(204);
    }
  } else if (req.get("sec-fetch-site") === "cross-site") {
    return res.status(403).json({ error: "This API only answers its own website." });
  }
  // Writes must be JSON: a plain HTML form on another site cannot send that
  if (/^(POST|PUT|PATCH)$/.test(req.method) && Number(req.get("content-length") || 0) > 0 && !req.is("application/json")) {
    return res.status(415).json({ error: "Send JSON." });
  }
  next();
}

export function apiHeaders(_req, res, next) {
  res.set({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  });
  next();
}

/** Is this a value we are willing to store? No operator-like or prototype keys, no absurd nesting. */
export function safeValue(v, depth = 0) {
  if (v === null || typeof v !== "object") return true;
  if (depth > 12) return false;
  if (Array.isArray(v)) return v.every((x) => safeValue(x, depth + 1));
  return Object.keys(v).every((k) => !k.startsWith("$") && !["__proto__", "constructor", "prototype"].includes(k) && safeValue(v[k], depth + 1));
}
