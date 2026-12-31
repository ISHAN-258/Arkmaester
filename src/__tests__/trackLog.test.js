import { describe, expect, it } from "vitest";
import { Stretches, howLong, trackWeek } from "../utils/trackLog.js";
import { partOf } from "../hooks/useTimer.js";

const T = 1_800_000_000_000, fine = { found: true, posture: 98, focus: 95, nod: 0 };
const run = (s, from, secs, m) => { for (let i = 0; i < secs; i++) s.update({ ...fine, ...m }, from + i * 1000); return from + secs * 1000; };
describe("the record of the tracker", () => {
  it("writes down what lasted, with time and length", () => {
    const s = new Stretches(); let t = run(s, T, 10, {}); const slouch = t;
    t = run(s, t, 9, { posture: 50 }); t = run(s, t, 5, {}); t = run(s, t, 6, { nod: 0.8, posture: 60 }); t = run(s, t, 5, {}); t = run(s, t, 7, { nod: -0.7 }); run(s, t, 5, {});
    expect(s.list().map((e) => [e.k, e.secs])).toEqual([["up", 6], ["down", 5], ["posture", 8]]);
    expect(s.list().at(-1).ts).toBe(slouch);
    const e = s.entry(T); expect(e.secs).toBe(46); expect(e.posture).toBeGreaterThan(80); expect(e.events).toHaveLength(3);
  });
  it("leaves out a glance, and time when the browser slept", () => {
    const s = new Stretches(); let t = run(s, T, 3, { focus: 10 }); t = run(s, t, 5, {}); expect(s.list()).toEqual([]);
    run(s, t + 60_000, 3, {}); expect(s.entry(T).secs).toBeLessThan(12);
  });
  it("adds up the week", () => {
    const w = trackWeek([{ id: 1, ts: T - 1000, secs: 60, posture: 80, focus: null, events: [{ k: "posture", ts: T, secs: 12 }] }, { id: 2, ts: T - 9 * 864e5, secs: 60, events: [] }], T);
    expect(w.week).toHaveLength(1); expect(w.posture).toBe(80); expect(w.focus).toBe(null); expect(w.by.posture).toEqual({ n: 1, secs: 12 }); expect(howLong(75)).toBe("1 min 15 s");
  });
});
describe("a round that was stopped early", () => {
  it("counts the time that was really studied", () => {
    expect(partOf({ mode: "focus", running: true, end: T + 900_000, secs: 1500 }, T)).toMatchObject({ end: T, secs: 600 });
    expect(partOf({ mode: "focus", running: false, left: 1300, secs: 1500 }, T).secs).toBe(200);
    expect(partOf({ mode: "focus", running: false, left: 1450, secs: 1500 }, T)).toBe(null);
    expect(partOf({ mode: "short", running: true, end: T, secs: 300 }, T)).toBe(null);
  });
});
