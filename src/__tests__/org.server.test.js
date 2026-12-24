// @vitest-environment node
import { describe, expect, it } from "vitest";
import { cleanCode, memberView, newCode } from "../../server/routes/org.js";

describe("organisations", () => {
  it("makes codes that are easy to read out", () => {
    for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    expect(cleanCode(" abcd-efgh ")).toBe("ABCDEFGH");
    expect(cleanCode({ $ne: null })).toBe("");
  });
  it("shows the admin totals only, from the day of joining", () => {
    const now = new Date(), day = now.toISOString().slice(0, 10);
    const v = memberView({ _id: "1", name: "Asha", email: "a@x.in", joinedAt: now }, {
      subjects: [{ id: 1, name: "Maths" }], tasks: [{ text: "SECRET", done: true }, { text: "SECRET" }],
      sessions: [{ date: day, secs: 60, subjId: 1, notes: "SECRET" }, { date: "2020-01-01", secs: 60 }, null], distractions: "broken",
    });
    expect(v.sessions).toEqual([{ date: day, secs: 60, subject: "Maths" }]);
    expect([v.done, v.open, v.distractions.length]).toEqual([1, 1, 0]);
    expect(JSON.stringify(v)).not.toMatch(/SECRET|@/);
  });
});
