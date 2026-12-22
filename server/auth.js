// Email + password accounts. No extra packages: Node's crypto does the hashing
// (scrypt) and signs a small token (HMAC-SHA256) that the browser keeps.
import crypto from "node:crypto";

const TOKEN_DAYS = 60;

function secret() {
  const s = process.env.AUTH_SECRET?.trim();
  if (s) return s;
  // Fallback so login works before AUTH_SECRET is set: derived from server-only secrets.
  const base = `${process.env.MONGODB_PASSWORD || ""}|${process.env.MONGODB_URI || ""}|${process.env.GEMINI_API_KEY || ""}|arkmaester-auth`;
  return crypto.createHash("sha256").update(base).digest("hex");
}

const b64 = (buf) => Buffer.from(buf).toString("base64url");

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${b64(salt)}$${b64(hash)}`;
}

export function verifyPassword(password, stored) {
  const [algo, saltB64, hashB64] = String(stored || "").split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64url");
  const got = crypto.scryptSync(password, Buffer.from(saltB64, "base64url"), expected.length);
  return crypto.timingSafeEqual(expected, got);
}

export function signToken(userId) {
  const payload = b64(JSON.stringify({ uid: userId, exp: Date.now() + TOKEN_DAYS * 864e5 }));
  const sig = b64(crypto.createHmac("sha256", secret()).update(payload).digest());
  return `${payload}.${sig}`;
}

export function verifyToken(token) {
  const [payload, sig] = String(token || "").split(".");
  if (!payload || !sig) return null;
  const expected = b64(crypto.createHmac("sha256", secret()).update(payload).digest());
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!data.uid || !data.exp || data.exp < Date.now()) return null;
    return data.uid;
  } catch {
    return null;
  }
}

/** The signed-in account id from "Authorization: Bearer <token>", or null. */
export function accountFromRequest(req) {
  const h = req.get("Authorization") || "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? verifyToken(m[1].trim()) : null;
}
