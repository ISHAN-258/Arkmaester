// Two-step login with an authenticator app (TOTP, RFC 6238), and a check for leaked passwords.
import crypto from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", STEP = 30;
export function base32(buf) { let bits = 0, v = 0, out = ""; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } v &= 0xff; } if (bits) out += B32[(v << (5 - bits)) & 31]; return out; }
function unbase32(s) { let bits = 0, v = 0; const out = []; for (const c of s) { v = (v << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } v &= 0xfff; } return Buffer.from(out); }

export const newSecret = () => base32(crypto.randomBytes(20));
export function codeAt(secret, step) {
  const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step)); const h = crypto.createHmac("sha1", unbase32(secret)).update(m).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
/** Returns the time step the code belongs to, or 0. A step at or before `last` was used already. */
export function checkCode(secret, code, last = 0, now = Date.now()) {
  const c = String(code || "").replace(/\s/g, ""); if (!/^\d{6}$/.test(c)) return 0; const s = Math.floor(now / 1000 / STEP);
  for (const k of [s, s - 1, s + 1]) if (k > last && crypto.timingSafeEqual(Buffer.from(codeAt(secret, k)), Buffer.from(c))) return k;
  return 0;
}

// The secret is stored encrypted, so a copy of the database alone cannot make codes
const box = (key) => crypto.createHash("sha256").update(`two-step|${key}`).digest();
export function seal(text, key) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", box(key), iv), d = Buffer.concat([c.update(text, "utf8"), c.final()]); return [iv, c.getAuthTag(), d].map((b) => b.toString("base64url")).join("."); }
export function open(sealed, key) { const [iv, tag, d] = String(sealed).split(".").map((x) => Buffer.from(x, "base64url")), c = crypto.createDecipheriv("aes-256-gcm", box(key), iv); c.setAuthTag(tag); return Buffer.concat([c.update(d), c.final()]).toString("utf8"); }

const tidy = (c) => String(c || "").toLowerCase().replace(/[^a-z2-7]/g, "");
export const hashBackup = (c) => crypto.createHash("sha256").update(tidy(c)).digest("base64url");
/** Ten one-time codes for the day the phone is lost. Random enough (50 bits) that a plain hash is safe. */
export const newBackups = () => Array.from({ length: 10 }, () => { const s = base32(crypto.randomBytes(7)).toLowerCase().slice(0, 10); return `${s.slice(0, 5)}-${s.slice(5)}`; });
export const looksLikeBackup = (c) => tidy(c).length === 10;

/** How often this password appears in known leaks. Only the first 5 letters of its hash leave the server. 0 when the service does not answer. */
export async function leakCount(password, fetchImpl = fetch) {
  const h = crypto.createHash("sha1").update(password).digest("hex").toUpperCase();
  try {
    const r = await fetchImpl(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { headers: { "Add-Padding": "true" }, signal: AbortSignal.timeout(2500) }); if (!r.ok) return 0;
    const line = (await r.text()).split("\n").find((l) => l.startsWith(h.slice(5))); return line ? Number(line.split(":")[1]) || 0 : 0;
  } catch { return 0; }
}

/** "Chrome on Android" from the browser's own description. */
export function device(ua = "") {
  const b = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "A browser";
  const o = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone or iPad" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : ""; return o ? `${b} on ${o}` : b;
}
