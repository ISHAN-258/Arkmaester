// @vitest-environment node
import { expect, it } from "vitest";
import { count } from "../../server/routes/stats.js";
const now = Date.parse("2026-12-28T20:00:00+05:30");
it("counts only what is really there, and nothing personal", async () => {
  const timer = (running, mode, left, ago) => ({ userId: "x", value: { timer: { running, mode, left, at: now - ago } } }); let asked;
  const db = { collection: (c) => (c === "users" ? { countDocuments: async () => 23 } : { distinct: async (_f, q) => { asked = q; return ["acct:1", "acct:2"]; }, find: () => ({ toArray: async () => [timer(true, "focus", 1500, 60e3), timer(true, "focus", 30, 60e3), timer(false, "focus", 1500, 0), timer(true, "short", 300, 0), {}] }) }) };
  expect(await count(db, now)).toEqual({ accounts: 23, week: 2, studying: 1, at: now });
  expect(+asked.updatedAt.$gte).toBe(now - 7 * 864e5); expect(asked.userId.test("acct:1")).toBe(true); expect(asked.userId.test("guest-1")).toBe(false);
});
