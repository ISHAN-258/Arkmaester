// @vitest-environment node
import { describe, expect, it } from "vitest";
import { score, roundTimes, streakTimes } from "../../server/routes/rank.js";
import { readPhoto } from "../../server/routes/auth.js";

const now = Date.parse("2026-12-31T20:00:00+05:30");                 // a Thursday
const at = (s) => Date.parse(`${s}:00+05:30`), min = (n, t) => ({ secs: n * 60, ts: at(t) });

describe("leaderboard points", () => {
  it("gives more per minute for longer rounds", () => {
    expect([10, 25, 50].map(roundTimes)).toEqual([1, 1.25, 1.5]);
    expect(score({ sessions: [min(20, "2026-12-31T10:00")] }, now).week).toEqual({ points: 20, mins: 20, answers: 0 });
    expect(score({ sessions: [min(60, "2026-12-31T10:00")] }, now).week.points).toBe(90);
  });
  it("adds the streak, up to one and a half times", () => {
    expect([1, 3, 6, 40].map(streakTimes).map((n) => +n.toFixed(1))).toEqual([1, 1.2, 1.5, 1.5]);
    const s = score({ sessions: [min(20, "2026-12-29T10:00"), min(20, "2026-12-30T10:00"), min(20, "2026-12-31T10:00")] }, now);
    expect(s.week.points).toBe(20 + 22 + 24); expect(s.streak).toBe(3);
  });
  it("starts the week on Monday and the month on the 1st, by Indian time", () => {
    const s = score({ sessions: [min(20, "2026-12-27T23:59"), min(20, "2026-12-01T00:01"), min(20, "2026-11-30T23:59"), min(20, "2026-12-28T00:01")] }, now);
    expect(s.week.mins).toBe(20); expect(s.month.mins).toBe(60);
  });
  it("counts answers, right ones more, the same question once", () => {
    const t = at("2026-12-31T10:00");
    const s = score({ review_log: [{ t, grade: "good" }, { t, grade: "again" }], quiz_log: [{ id: "a", t, ok: true }, { id: "a", t, ok: true }, { id: "b", t, ok: false }] }, now);
    expect(s.week).toEqual({ points: 2 + 1 + 3 + 1, mins: 0, answers: 4 });
  });
  it("is not fooled by made-up numbers", () => {
    const t = at("2026-12-31T10:00");
    const s = score({ sessions: [{ secs: 1e12, ts: t }, { secs: 600, ts: now + 1e9 }, { secs: "x", ts: t }, null, ...Array(50).fill({ secs: 10800, ts: t })], review_log: Array(5000).fill({ t, grade: "easy" }) }, now);
    expect(s.week.mins).toBe(720); expect(s.week.points).toBe(720 * 1.5 + 200);
    expect(score({ sessions: "no", quiz_log: 5 }, now).week.points).toBe(0);
  });
});

describe("profile photo", () => {
  it("takes a small JPEG and nothing else", () => {
    const jpg = Buffer.concat([Buffer.from("ffd8ffe0", "hex"), Buffer.alloc(400), Buffer.from("ffd9", "hex")]).toString("base64");
    expect(readPhoto(`data:image/jpeg;base64,${jpg}`)?.length).toBe(406);
    expect(readPhoto(`data:image/svg+xml;base64,${jpg}`)).toBeNull();
    expect(readPhoto(`data:image/jpeg;base64,${Buffer.from("<script>".repeat(60)).toString("base64")}`)).toBeNull();
    expect(readPhoto("data:image/jpeg;base64," + "A".repeat(2e5))).toBeNull();
    expect(readPhoto({ $ne: 1 })).toBeNull();
  });
});
