import heads from "./data/heads.json";
import { describe, expect, it } from "vitest";
import { readFace } from "../utils/faceMesh.js";
import { readPose } from "../utils/mediapipe.js";
import { Sitter, onScreen } from "../utils/sitter.js";

// What the real models answered for a 3D head turned by known angles (degrees), lowered (dy, decimetres) and moved closer.
const results = (h) => [{ poseLandmarks: Array.from({ length: 33 }, (_, i) => (h.pose[i] ? { x: h.pose[i][0], y: h.pose[i][1], visibility: h.pose[i][2] } : { x: 0.5, y: 0.9, visibility: 0 })) },
  h.face && { multiFaceLandmarks: [Array.from({ length: 478 }, (_, i) => { const p = h.face[i] || [0.5, 0.5, 0]; return { x: p[0], y: p[1], z: p[2] }; })] }];
const read = (h) => { const [p, f] = results(h); return [readPose(p), f && readFace(f)]; };
const at = (q) => heads.find((h) => Object.entries({ yaw: undefined, pitch: undefined, roll: undefined, dy: undefined, near: undefined, ...q }).every(([k, v]) => h[k] === v)), start = at({ yaw: 0, pitch: 0 });
const sitter = (face = true) => { const s = new Sitter(); for (let i = 0; i < 8; i++) { const [p, f] = read(start); s.learn(p, face ? f : null); } return s; };
const see = (h, n = 3, s = sitter(), m = {}) => { let r; const [p, f] = read(h); for (let i = 0; i < n; i++) r = s.look(p, f && { ...f, ...m }); return r; };

describe("the head in degrees", () => {
  it("is right within a few degrees", () => {
    const off = heads.filter((h) => h.face && h.yaw !== undefined && Math.abs(h.yaw) <= 30 && h.pitch <= 30).map((h) => { const r = see(h); return [Math.abs(r.turn - h.yaw), Math.abs(r.nod - h.pitch)]; });
    const mean = (k) => off.reduce((a, x) => a + x[k], 0) / off.length;
    expect(mean(0)).toBeLessThan(4); expect(mean(1)).toBeLessThan(4); expect(Math.max(...off.map((x) => x[0]))).toBeLessThan(12);
  });
  it("calls it by its name: on the screen, past the edge, over the book", () => {
    expect(see(at({ yaw: 15, pitch: 0 }))).toMatchObject({ found: true, down: false }); expect(see(at({ yaw: 15, pitch: 0 })).focus).toBeGreaterThan(65);
    expect(see(at({ yaw: -45, pitch: 0 })).focus).toBeLessThan(50); expect(see(at({ yaw: 45, pitch: 0 })).focus).toBeLessThan(50);
    expect(see(at({ yaw: 0, pitch: 30 }))).toMatchObject({ down: true, focus: 100 }); expect(see(at({ yaw: -30, pitch: 30 }))).toMatchObject({ down: true, focus: 100 });
  });
});
describe("sitting", () => {
  it("looking down is not slouching, sinking down is", () => {
    for (const pitch of [-15, 0, 15, 30]) expect(see(at({ yaw: 0, pitch })).posture).toBeGreaterThan(75);
    expect(see(at({ dy: 0.3 })).posture).toBeGreaterThan(72); expect(see(at({ dy: 0.9 })).posture).toBeLessThan(65);
  });
  it("notices a face that comes too close, and lets a small lean pass", () => { expect(see(at({ near: 1.2 })).posture).toBeGreaterThan(80); expect(see(at({ near: 1.4 })).posture).toBeLessThan(72); });
  it("leaning the head to the side is fine", () => { for (const roll of [-15, 15]) expect(see(at({ roll }))).toMatchObject({ asleep: false, down: false }); });
});
describe("eyes", () => {
  it("head turned, eyes back on the screen: still looking at the screen", () => {
    const f = read(at({ yaw: 30, pitch: 0 }))[1], free = see(at({ yaw: 30, pitch: 0 })).gaze, back = see(at({ yaw: 30, pitch: 0 }), 3, sitter(), { side: f.side - 0.17 }).gaze;
    expect(back).toBeLessThan(free - 12); expect(onScreen(back)).toBeGreaterThan(65);
  });
  it("closed eyes with the head up count at once, over a book only when nothing moves for long", () => {
    expect(see(start, 1, sitter(), { open: 0.08 })).toMatchObject({ shut: true, asleep: true });
    const book = at({ yaw: 0, pitch: 30 }); expect(see(book, 10, sitter(), { open: 0.06 }).asleep).toBe(false); expect(see(book, 30, sitter(), { open: 0.06 }).asleep).toBe(true);
    const s = sitter(), [p, f] = read(book); let r; for (let i = 0; i < 40; i++) r = s.look(p, { ...f, open: 0.06, pitch: f.pitch + (i % 2) * 4 }); expect(r.asleep).toBe(false);          // writing moves the head
    expect(see(book, 5, sitter(), { open: 0.13 }).shut).toBe(false);                                                                                                                 // lids are lower when reading a book
  });
});
describe("learning", () => {
  it("waits for a calm moment", () => {
    const s = new Sitter(), a = read(at({ yaw: -30, pitch: 0 })), b = read(start); for (let i = 0; i < 12; i++) s.learn(...(i % 2 ? a : b)); expect(s.base).toBe(null);
    for (let i = 0; i < 8; i++) s.learn(...b); expect(s.base).not.toBe(null); expect(Math.abs(s.base.face.yaw)).toBeLessThan(4);
  });
  it("goes on without the face model, and takes it in when it comes later", () => {
    const s = sitter(false); expect(s.base.face).toBe(null); const [p, f] = read(start); expect(s.look(p, null)).toMatchObject({ found: true, open: null }); for (let i = 0; i < 8; i++) s.look(p, f); expect(s.base.face).not.toBe(null);
  });
  it("one wrong look changes nothing", () => { const s = sitter(); see(start, 3, s); expect(see(at({ yaw: 45, pitch: 0 }), 1, s).focus).toBeGreaterThan(90); expect(see(at({ yaw: 45, pitch: 0 }), 1, s).focus).toBeLessThan(50); });
});
