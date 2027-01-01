import { describe, expect, it } from "vitest";
import { Pieces, inContext } from "../utils/pieces.js";
import { readFace } from "../utils/faceMesh.js";

const T = 1_800_000_000_000, ok = { found: true, gaze: 0, nod: 0, asleep: false };
const run = (p, from, secs, m = {}) => { for (let i = 0; i < secs; i++) p.add({ ...ok, ...m }, from + i * 1000); return from + secs * 1000; };
describe("pieces of 10 seconds", () => {
  it("judges each piece and counts the share that was work", () => {
    const p = new Pieces(); let t = run(p, T, 20); t = run(p, t, 30, { gaze: 42 }); t = run(p, t, 20, { asleep: true }); t = run(p, t, 10, { nod: 30 }); t = run(p, t, 10, { found: false }); run(p, t, 1);
    expect(p.all.map((x) => x.label)).toEqual(["work", "work", "off", "off", "off", "sleepy", "sleepy", "desk", "away"]); expect(p.kept()).toBe(38);
  });
  it("a blink is not sleeping, and a book at the side is work", () => {
    const p = new Pieces(); for (let i = 0; i < 11; i++) p.add({ ...ok, asleep: i % 4 === 0 }, T + i * 1000); expect(p.all[0].label).toBe("work");
    const q = new Pieces(); run(q, T, 11, { nod: 28, gaze: -40 }); expect(q.all[0].label).toBe("desk");
  });
  it("a short look away between work is thinking; a long one, or one at the end, is not", () => {
    const l = (w, from = 0) => w.split(" ").map((label, i) => ({ label, t: T + (from + i) * 10_000 }));
    expect(inContext(l("work off off work"))).toEqual(["work", "work", "work", "work"]); expect(inContext(l("work off off off work"))).toEqual(["work", "off", "off", "off", "work"]);
    expect(inContext(l("desk sleepy desk sleepy sleepy desk"))).toEqual(["desk", "desk", "desk", "sleepy", "sleepy", "desk"]); expect(inContext(l("work off"))).toEqual(["work", "off"]); expect(inContext(l("away off work"))).toEqual(["away", "off", "work"]);
    expect(inContext([...l("work off"), ...l("work", 60)])).toEqual(["work", "off", "work"]);
  });
});
describe("readFace", () => {
  const face = (open, side) => { const l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })); const eye = (o, i, tops, bots, iris, x) => { l[o] = { x, y: 0.4 }; l[i] = { x: x + 0.1, y: 0.4 }; tops.forEach((k, n) => { l[k] = { x: x + 0.05 + (n - 1) * 0.01, y: 0.4 - open / 2 }; l[bots[n]] = { x: x + 0.05 + (n - 1) * 0.01, y: 0.4 + open / 2 }; }); l[iris] = { x: x + 0.1 * side, y: 0.4 }; }; eye(33, 133, [160, 159, 158], [144, 145, 153], 468, 0.3); eye(362, 263, [385, 386, 387], [380, 374, 373], 473, 0.6); return { multiFaceLandmarks: [l] }; };
  it("tells open from closed, and where the eyes look", () => {
    expect(readFace(face(0.04, 0.5)).open).toBeGreaterThan(0.25); expect(readFace(face(0.01, 0.5)).open).toBeLessThan(0.1);
    expect(readFace(face(0.04, 0.7)).side).toBeCloseTo(0.7); expect(readFace({})).toBe(null);
  });
});
