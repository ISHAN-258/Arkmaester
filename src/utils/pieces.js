// The session in pieces of 10 seconds. Each piece gets one word, judged on this laptop from numbers; nothing is sent anywhere.
// A piece is then read together with its neighbours: a short look away between two stretches of work is thinking, not a break.
import { mid } from "./head.js";
import { DESK, DOWN, OFF } from "./sitter.js";

export const PIECE_MS = 10_000, WORDS = ["work", "desk", "off", "sleepy", "away"];
const KEPT = new Set(["work", "desk"]), LEAST_LOOKS = 4, MOST = 2200, GAP = PIECE_MS * 1.6;
const SHORT = { off: 2, sleepy: 1 };        // so many pieces in a row are forgiven when there is work on both sides
const share = (l, f) => Math.round((l.filter(f).length / (l.length || 1)) * 100);

/** One piece on its own. Shares of looks, so a blink or one wrong look does not decide. */
export function own(p) {
  if (p.seen < 40) return "away";
  if (p.asleep >= 60) return "sleepy";
  if (p.nod != null && p.nod > DOWN && Math.abs(p.look) < DESK) return "desk";
  return p.off > 50 ? "off" : "work";
}
/** All pieces with their neighbours in mind. */
export function inContext(all) {
  const out = all.map((p) => p.label);
  for (let i = 0; i < all.length; i++) {
    const k = all[i].label; let j = i; while (j + 1 < all.length && all[j + 1].label === k && all[j + 1].t - all[j].t < GAP) j++;
    const before = all[i - 1], after = all[j + 1];
    if (SHORT[k] >= j - i + 1 && before && after && KEPT.has(before.label) && KEPT.has(after.label) && all[i].t - before.t < GAP && after.t - all[j].t < GAP) out.fill(before.label, i, j + 1);
    i = j;
  }
  return out;
}

export class Pieces {
  constructor() { this.reset(); }
  reset() { this.all = []; this.now = []; this.from = 0; }
  /** look: what Sitter.look() says. */
  add(l, now = Date.now()) {
    if (this.from && now - this.from >= PIECE_MS) this.close();
    if (!this.from) this.from = now;
    this.now.push(l);
  }
  close() {
    const l = this.now, t = this.from; this.now = []; this.from = 0;
    if (l.length < LEAST_LOOKS) return;                       // the browser slept: unknown
    const here = l.filter((x) => x.found), m = (k) => { const v = here.map((x) => x[k]).filter((x) => x != null); return v.length ? mid(v) : null; };
    const p = { t, seen: share(l, (x) => x.found), look: m("gaze") ?? 0, nod: m("nod"), off: share(here, (x) => x.gaze != null && Math.abs(x.gaze) > OFF), asleep: share(here, (x) => x.asleep) };
    p.label = own(p); this.all.push(p); if (this.all.length > MOST) this.all.shift();
  }
  /** Share of the time at the desk that was spent working, or null while that is too short to say. */
  kept() { const here = inContext(this.all).filter((k) => k !== "away"); return here.length < 2 ? null : Math.round((here.filter((k) => KEPT.has(k)).length / here.length) * 100); }
}
