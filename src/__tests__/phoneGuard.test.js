import { describe, it, expect } from "vitest";
import { PhoneGuard } from "../utils/phoneGuard.js";

const DOWN = { x: 0, y: 0, z: -9.8 }, FACE_UP = { x: 0.2, y: 0.1, z: 9.8 }, HELD = { x: 0.5, y: 7.5, z: 6 };
const feed = (g, clock, v, ms, noise = 0) => { const ev = []; for (let t = 0; t < ms; t += 50) { clock.t += 50; const n = () => (Math.sin(clock.t * 7.3) * noise); const r = g.push({ x: v.x + n(), y: v.y - n(), z: v.z + n() }, clock.t); if (r.event) ev.push(r.event); } return ev; };
const fresh = () => ({ g: new PhoneGuard(), c: { t: 1e6 } });

describe("PhoneGuard", () => {
  it("waits until the phone lies still, face up or face down", () => {
    for (const v of [DOWN, FACE_UP]) { const { g, c } = fresh(); feed(g, c, v, 1500); expect(g.state).toBe("placing"); feed(g, c, v, 1500); expect(g.state).toBe("down"); }
    const { g, c } = fresh(); feed(g, c, HELD, 10000); expect(g.state).toBe("placing");
  });
  it("counts one pick-up when it is really used, and guards again once it is back", () => {
    const { g, c } = fresh(); feed(g, c, DOWN, 3000);
    expect(feed(g, c, HELD, 30000, 1)).toEqual(["lifted", "counted"]);
    expect(feed(g, c, DOWN, 4000)).toEqual(["down"]);
    expect(feed(g, c, HELD, 8000)).toEqual(["lifted", "counted"]);
  });
  it("does not count a quick look at the time", () => {
    const { g, c } = fresh(); feed(g, c, DOWN, 3000);
    expect(feed(g, c, HELD, 2500)).toEqual(["lifted"]);
    expect(feed(g, c, DOWN, 1000)).toEqual([]);
  });
  it("ignores knocks and typing on the table for an hour", () => {
    const { g, c } = fresh(); feed(g, c, DOWN, 3000);
    expect(feed(g, c, DOWN, 3600e3, 3)).toEqual([]);
    expect(feed(g, c, { x: 9, y: 0, z: -4 }, 200)).toEqual([]);
    expect(feed(g, c, DOWN, 2000)).toEqual([]);
  });
  it("counts at once when another app is opened, but never twice", () => {
    const { g, c } = fresh(); feed(g, c, DOWN, 3000); expect(g.left()).toBe(false);
    feed(g, c, HELD, 1500); expect(g.left()).toBe(true); expect(g.left()).toBe(false);
    expect(feed(g, c, HELD, 9000)).toEqual([]);
  });
  it("survives a phone that gives no readings", () => expect(new PhoneGuard().push({ x: null, y: null, z: null }).state).toBe("placing"));
});
