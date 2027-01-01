import { describe, expect, it } from "vitest";
import { Pieces, own, rows } from "../utils/pieces.js";
import { Stretches } from "../utils/trackLog.js";
import { readFace } from "../utils/faceMesh.js";

const T = 1_800_000_000_000, ok = { found: true, turn: 0, side: 0, look: 0, nod: 0, open: 98, posture: 96, near: 100 };
const run = (p, from, secs, m = {}) => { for (let i = 0; i < secs; i++) p.add({ ...ok, ...m }, from + i * 1000); return from + secs * 1000; };
describe("pieces of 10 seconds", () => {
  it("judges each piece and counts the share that was work", () => {
    const p = new Pieces(); let t = run(p, T, 20); t = run(p, t, 10, { look: 1.3, turn: 1.3 }); t = run(p, t, 10, { open: 20 }); t = run(p, t, 10, { nod: 0.8 }); t = run(p, t, 10, { found: false }); run(p, t, 1);
    expect(p.all.map((x) => x.label)).toEqual(["work", "work", "off", "sleepy", "desk", "away"]);
    expect(p.kept()).toBe(60);
  });
  it("a blink is not sleeping, and turning the head while the eyes stay on the screen is work", () => {
    const p = new Pieces(); for (let i = 0; i < 11; i++) p.add({ ...ok, open: i % 4 === 0 ? 10 : 97, turn: 0.8, side: -0.7, look: 0.1 }, T + i * 1000);
    expect(p.all[0].label).toBe("work");
  });
  it("does not ask the AI when all is clear, asks again when no answer came", () => {
    const p = new Pieces(); let t = run(p, T, 61); expect(p.toAsk()).toEqual([]);
    run(p, t + 20_000, 61, { nod: 0.7, open: 60 }); const l = p.toAsk(); expect(l.length).toBeGreaterThan(4); expect(p.toAsk()).toEqual([]);
    p.again(l); expect(p.toAsk()).toHaveLength(l.length);
  });
  it("sends numbers only", () => {
    const p = new Pieces(); run(p, T, 21, { nod: 0.7, near: null }); const r = rows(p.all);
    expect(r[0]).toHaveLength(9); expect(r.flat().every((v) => v === null || typeof v === "number")).toBe(true);
  });
  it("the AI's word wins: in the score, the list, and for alerts", () => {
    const p = new Pieces(), s = new Stretches(); let t = T;
    const go = (secs, look, m) => { for (let i = 0; i < secs; i++) { p.add({ ...ok, ...look }, t); s.update({ found: true, posture: 96, focus: 95, nod: 0, open: 98, ...m }, t); t += 1000; } };
    go(20, {}, {}); const from = t; go(20, { look: 1.2, turn: 1.2 }, { focus: 30 }); go(31, {}, {});
    expect(s.list().map((e) => e.k)).toEqual(["focus"]); expect(p.kept()).toBe(71);
    p.settle(p.all, { labels: ["work", "work", "work", "work", "work", "sleepy", "sleepy"], slouch: [] }); const fine = s.settle(p.all);
    expect(fine.focus.some(([a, b]) => from + 12_000 >= a && from + 12_000 < b)).toBe(true);
    expect(s.entry(T).events).toEqual([{ k: "sleepy", ts: p.all[5].t, secs: 20, ai: true }]); expect(p.kept()).toBe(71);
  });
});
describe("readFace", () => {
  const face = (open, side) => { const l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 })); const eye = (o, i, top, bot, iris, x) => { l[o] = { x, y: 0.4 }; l[i] = { x: x + 0.1, y: 0.4 }; l[top] = { x: x + 0.05, y: 0.4 - open / 2 }; l[bot] = { x: x + 0.05, y: 0.4 + open / 2 }; l[iris] = { x: x + 0.1 * side, y: 0.4 }; }; eye(33, 133, 159, 145, 468, 0.3); eye(362, 263, 386, 374, 473, 0.6); return { multiFaceLandmarks: [l] }; };
  it("tells open from closed, and where the eyes look", () => {
    expect(readFace(face(0.04, 0.5)).open).toBeGreaterThan(0.25); expect(readFace(face(0.01, 0.5)).open).toBeLessThan(0.1);
    expect(readFace(face(0.04, 0.7)).side).toBeCloseTo(0.7); expect(readFace({})).toBe(null);
  });
});
