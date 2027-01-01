// Turns the points of the two models into what the person does, compared with how they sat at the start.
// No camera and no browser in here, so all of it can be tested with recorded points.
import { mid, roughAngles } from "./head.js";

const LEARN = 8, PATIENCE = 24, STEADY = 14;         // looks to learn from; give up waiting for a calm moment after so many; degrees
export const OFF = 28, DOWN = 16, UP = -18, DESK = 55;   // degrees: past the edge of the screen, head down, head up, still over the desk
const SHUT = 42, SHUT_DOWN = 30;                     // eyes: % of the person's own opening. Looking down lowers the lids, so less counts there
const STILL = 2.5, ASLEEP = 20;                      // head down with closed eyes is sleeping only if it does not move for 20 looks
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), span = (l) => { const s = [...l].sort((a, b) => a - b); return s.length < 4 ? Infinity : s.at(-2) - s[1]; };
const some = (l, k) => { const v = l.map((q) => q[k]).filter((x) => x != null); return v.length * 2 >= l.length && v.length ? mid(v) : null; };

/** 100 while the eyes are on the screen, 50 at its edge. */
export const onScreen = (deg) => Math.round(clamp(100 - ((Math.abs(deg) - 12) * 50) / (OFF + 2 - 12), 0, 100));

export class Sitter {
  constructor() { this.reset(); }
  reset() { this.base = null; this.seen = []; this.late = []; this.last = { gaze: [], nod: [], posture: [] }; this.before = null; this.calm = 0; }
  /** Middle value of the last three looks: one wrong look changes nothing, a real change shows after two. */
  even(k, v) { const l = this.last[k]; if (v == null) { l.length = 0; return null; } l.push(v); if (l.length > 3) l.shift(); return mid(l); }

  /** Learns how this person sits: 8 looks in a calm moment, not while they are still moving. Returns percent. */
  learn(pose, face) {
    if (pose.found && (pose.ratio !== null || this.seen.length || ++this.calm > 20)) this.seen.push({ ...roughAngles(pose), ratio: pose.ratio, tilt: pose.tilt, face });
    const n = this.seen.length, l = this.seen.slice(-LEARN), turns = l.map((q) => q.face?.yaw ?? q.yaw), nods = l.map((q) => q.face?.pitch ?? q.pitch ?? 0);
    if (n >= LEARN && ((span(turns) < STEADY && span(nods) < STEADY) || n >= PATIENCE)) {
      const f = l.map((q) => q.face).filter(Boolean);
      this.base = { yaw: some(l, "yaw") ?? 0, pitch: some(l, "pitch") ?? 0, ratio: some(l, "ratio"), tilt: some(l, "tilt"), face: f.length * 2 >= LEARN ? this.ofFace(f) : null };
      this.calm = 0; return 100;
    }
    return Math.min(95, Math.round((n / LEARN) * 100));
  }
  ofFace(f) { const open = some(f, "open"); return open > 0.14 ? { yaw: some(f, "yaw"), pitch: some(f, "pitch"), open, side: some(f, "side"), size: some(f, "size"), from: some(f, "yaw") } : null; }

  /** One look. Everything in degrees or percent; null = can't be said. */
  look(pose, face) {
    const b = this.base, seen = pose.found || !!face;
    if (!seen) { for (const k of Object.keys(this.last)) this.last[k].length = 0; this.calm = 0; this.before = null; return { found: false, gaze: null, turn: null, nod: null, eyes: null, open: null, shut: false, asleep: false, down: false, up: false, posture: null, focus: null, near: null, move: 0 }; }
    if (face && !b.face) { this.late.push(face); if (this.late.length >= LEARN) { b.face = this.ofFace(this.late); this.late = []; } }      // the face model came later than the body model
    const sharp = face && b.face, rough = roughAngles(pose);
    const turn = sharp ? face.yaw - b.face.yaw : rough.yaw - b.yaw, tip = sharp ? face.pitch - b.face.pitch : rough.pitch === null ? null : rough.pitch - b.pitch;
    const open = sharp ? Math.min(100, Math.round((face.open / b.face.open) * 100)) : null, nod = this.even("nod", tip), down_ = nod !== null && nod > DOWN;
    const shut = open !== null && open < (nod !== null && nod > 12 ? SHUT_DOWN : SHUT);
    // The eyes move inside the head: turned away with the eyes back on the screen is still looking at the screen.
    // A turned head alone also shifts the iris in the picture, that part is taken out.
    let eyes = 0;
    if (sharp && !shut && Math.abs(turn) < 35) { const d = (face.side - b.face.side - 0.0052 * turn) * 150; eyes = clamp(Math.sign(d) * Math.max(0, Math.abs(d) - 6), -30, 30); }
    const gaze = this.even("gaze", turn + eyes), desk = down_ && Math.abs(gaze) < DESK;

    const move = this.before ? Math.abs(turn - this.before.turn) + Math.abs((tip ?? 0) - (this.before.tip ?? 0)) : 0;
    this.before = { turn, tip }; this.calm = move < STILL ? this.calm + 1 : 0;
    const asleep = shut && (!down_ || this.calm >= ASLEEP);

    // Sitting: eyes sink towards the shoulders (the nod itself taken out), face comes close, shoulders hang to one side
    const marks = [], near = sharp ? Math.round((face.size / b.face.size) * 100) : null;
    if (pose.ratio != null && b.ratio) { const up = pose.ratio + 0.0145 * b.ratio * clamp(nod ?? 0, -15, 45); marks.push(100 - Math.max(0, 1 - up / b.ratio) * 180); if (pose.tilt != null && b.tilt != null) marks.push(100 - Math.max(0, Math.abs(pose.tilt - b.tilt) - 7) * 3); }
    if (near !== null && (marks.length || near > 130)) marks.push(100 - Math.max(0, near - 112) * 1.3);
    const posture = this.even("posture", marks.length ? clamp(Math.min(...marks), 0, 100) : null);

    // The chair moves a little over the hours. The middle follows slowly, never more than 12 degrees, and only while the person looks at the screen.
    if (sharp && !shut && Math.abs(gaze) < 10 && Math.abs(turn) < 15) b.face.yaw = clamp(b.face.yaw + turn * 0.01, b.face.from - 12, b.face.from + 12);
    const r = (v) => (v == null ? null : Math.round(v));
    return { found: true, turn: r(turn), eyes: sharp ? r(eyes) : null, gaze: r(gaze), nod: r(nod), open, shut, asleep, down: down_, up: nod !== null && nod < UP, desk, posture: r(posture), focus: desk ? 100 : onScreen(gaze), near, move: Math.round(move * 10) / 10 };
  }
}
