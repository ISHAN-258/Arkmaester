// @vitest-environment node
import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { hashPassword, verifyPassword, verifyOrPretend, needsRehash, passwordProblem, signSession, readSession } from "../../server/auth.js";
import { originAllowed, safeValue, hit } from "../../server/security.js";
import { csvCell } from "../utils/export.js";

describe("passwords", () => {
  it("hashes, checks, and still accepts hashes made before", async () => {
    const h = await hashPassword("secret-pass-1");
    expect(await verifyPassword("secret-pass-1", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(needsRehash(h)).toBe(false);
    const salt = crypto.randomBytes(16), old = `scrypt$${salt.toString("base64url")}$${crypto.scryptSync("old-pass", salt, 64).toString("base64url")}`;
    expect(await verifyPassword("old-pass", old)).toBe(true);
    expect(needsRehash(old)).toBe(true);
    expect(await verifyOrPretend("x", null)).toBe(false);
  });
  it("refuses weak ones", () => {
    for (const p of ["short", "password123", "1234567890", "aaaaaaaaaaaa", "x".repeat(200)]) expect(passwordProblem(p)).not.toBe("");
    expect(passwordProblem("ramesh1234", { email: "ramesh@x.in" })).not.toBe("");
    expect(passwordProblem("neela-patang-chai")).toBe("");
  });
});

describe("sessions", () => {
  const key = "k".repeat(40);
  it("signs and reads, rejects tampering, other keys and old ones", () => {
    const t = signSession({ uid: "abc", v: 2 }, key);
    expect(readSession(t, key)).toMatchObject({ uid: "abc", v: 2 });
    expect(readSession(t.slice(0, -2) + "xx", key)).toBe(null);
    expect(readSession(t, "z".repeat(40))).toBe(null);
    expect(readSession(signSession({ uid: "abc" }, key, -1), key)).toBe(null);
    expect(readSession("nope", key)).toBe(null);
  });
});

describe("requests", () => {
  const req = (host) => ({ get: (h) => (h === "host" ? host : undefined) });
  it("only answers its own site", () => {
    expect(originAllowed(req("arkmaester.vercel.app"), "https://arkmaester.vercel.app")).toBe(true);
    expect(originAllowed(req("arkmaester.vercel.app"), "https://evil.example")).toBe(false);
    expect(originAllowed(req("arkmaester.vercel.app"), "null")).toBe(false);
  });
  it("refuses operator and prototype keys", () => {
    expect(safeValue([{ a: 1, b: { c: "x" } }])).toBe(true);
    expect(safeValue({ $where: "1" })).toBe(false);
    expect(safeValue(JSON.parse('{"a":{"__proto__":{"x":1}}}'))).toBe(false);
  });
  it("limits repeated calls", async () => {
    const got = [];
    for (let i = 0; i < 4; i++) got.push(await hit("t", "me", 3, 60e3, { shared: false }));
    expect(got.slice(0, 3)).toEqual([0, 0, 0]);
    expect(got[3]).toBeGreaterThan(0);
  });
  it("keeps formulas out of CSV files", () => expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`));
});
