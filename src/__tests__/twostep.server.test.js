// @vitest-environment node
import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { base32, checkCode, codeAt, device, hashBackup, leakCount, looksLikeBackup, newBackups, newSecret, open, seal } from "../../server/twostep.js";
describe("two-step login", () => {
  it("matches the RFC 6238 examples", () => { const s = base32(Buffer.from("12345678901234567890")); expect(codeAt(s, Math.floor(59 / 30))).toBe("287082"); expect(codeAt(s, Math.floor(1111111109 / 30))).toBe("081804"); });
  it("accepts a code once, and only near its time", () => { const s = newSecret(), now = 1.7e12, k = Math.floor(now / 30000), c = codeAt(s, k); expect(checkCode(s, c, 0, now)).toBe(k); expect(checkCode(s, c, k, now)).toBe(0); expect(checkCode(s, c, 0, now + 120000)).toBe(0); expect(checkCode(s, "abc", 0, now)).toBe(0); });
  it("keeps the secret sealed", () => { const x = seal("SECRET", "key"); expect(x).not.toContain("SECRET"); expect(open(x, "key")).toBe("SECRET"); expect(() => open(x, "other")).toThrow(); });
  it("makes backup codes that survive how people type them", () => { const [c] = newBackups(); expect(looksLikeBackup(c)).toBe(true); expect(hashBackup(` ${c.toUpperCase().replace("-", " ")}`)).toBe(hashBackup(c)); });
  it("finds leaked passwords without sending them", async () => { const h = crypto.createHash("sha1").update("abc").digest("hex").toUpperCase(); let url; const f = async (u) => { url = u; return { ok: true, text: async () => `${h.slice(5)}:42\r\nX:1` }; }; expect(await leakCount("abc", f)).toBe(42); expect(url.endsWith(h.slice(0, 5))).toBe(true); expect(await leakCount("abc", async () => { throw new Error("down"); })).toBe(0); });
  it("names the device", () => expect(device("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36")).toBe("Chrome on Android"));
});
