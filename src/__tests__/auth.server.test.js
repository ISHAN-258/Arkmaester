import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, signToken, verifyToken, accountFromRequest } from "../../server/auth.js";

describe("server auth helpers", () => {
  it("hashes and checks passwords", () => {
    const h = hashPassword("secret-pass-1");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("secret-pass-1", h)).toBe(true);
    expect(verifyPassword("wrong", h)).toBe(false);
  });
  it("signs and verifies tokens, rejects tampering", () => {
    const t = signToken("abc123");
    expect(verifyToken(t)).toBe("abc123");
    expect(verifyToken(t.slice(0, -2) + "xx")).toBe(null);
    expect(verifyToken("nope")).toBe(null);
  });
  it("reads the bearer token from a request", () => {
    const t = signToken("u1");
    const req = { get: (h) => (h === "Authorization" ? `Bearer ${t}` : undefined) };
    expect(accountFromRequest(req)).toBe("u1");
    expect(accountFromRequest({ get: () => undefined })).toBe(null);
  });
});
