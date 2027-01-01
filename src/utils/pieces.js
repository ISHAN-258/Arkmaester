// The session in pieces of 10 seconds. Each piece is a few numbers; this laptop judges it at once, the AI can correct it later.
// The AI gets these numbers and nothing else: no picture, no name, no subject.
export const PIECE_MS = 10_000, WORDS = ["work", "desk", "off", "sleepy", "away"];
const KEPT = new Set(["work", "desk"]), LEAST_LOOKS = 4, MOST = 2200;
const mid = (l) => (l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : null);
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);

/** What this laptop says about a piece. */
export function own(p) {
  if (p.seen < 40) return "away";
  if (p.open != null && p.open < 45) return "sleepy";
  if (p.nod != null && p.nod > 0.45) return "desk";
  return Math.abs(p.look) > 0.9 ? "off" : "work";
}
/** Is there something in it that the numbers alone do not settle? */
export const unclear = (p) => p.label !== "work" && p.label !== "away" || (p.posture != null && p.posture < 72) || (p.open != null && p.open < 65 && p.seen >= 40) || Math.abs(p.look) > 0.65;

export class Pieces {
  constructor() { this.reset(); }
  reset() { this.all = []; this.now = []; this.from = 0; this.asked = 0; this.ai = 0; }
  /** look: { found, turn, side, look, nod, open, posture, near }. Everything is measured against how the person sat at the start. */
  add(l, now = Date.now()) {
    if (this.from && now - this.from >= PIECE_MS) this.close();
    if (!this.from) this.from = now;
    this.now.push(l);
  }
  close() {
    const l = this.now, t = this.from; this.now = []; this.from = 0;
    if (l.length < LEAST_LOOKS) return;                       // the browser slept: unknown
    const in_ = l.filter((x) => x.found), m = (k) => mid(in_.map((x) => x[k]).filter((v) => v != null)), turns = in_.map((x) => x.turn);
    const p = { t, seen: Math.round((in_.length / l.length) * 100), turn: r2(m("turn") ?? 0), look: r2(m("look") ?? 0), eyes: r2(m("side")), nod: r2(m("nod")), open: m("open"), posture: m("posture"), near: m("near"),
      move: r2(turns.length > 1 ? turns.slice(1).reduce((a, v, i) => a + Math.abs(v - turns[i]), 0) / (turns.length - 1) : 0) };
    p.label = own(p); this.all.push(p); if (this.all.length > MOST) { this.all.shift(); this.asked = Math.max(0, this.asked - 1); }
  }
  /** What the AI has not seen yet, at most 36 pieces. Empty when nothing in it is unclear. */
  toAsk() { const l = this.all.slice(this.asked).slice(-36); this.asked = this.all.length; return l.filter(unclear).length >= 2 ? l : []; }
  /** No answer came: ask again next time. */
  again(l) { this.asked = Math.max(0, this.asked - l.length); }
  /** The AI's word counts more than ours. */
  settle(asked, { labels, slouch }) { asked.forEach((p, i) => { if (!WORDS.includes(labels[i])) return; p.label = labels[i]; p.slouch = slouch.includes(i); p.ai = true; }); this.ai = asked.at(-1)?.t + PIECE_MS || this.ai; }
  /** Share of the time at the desk that was spent working, or null while that is too short to say. */
  kept() { const here = this.all.filter((p) => p.label !== "away"); return here.length < 2 ? null : Math.round((here.filter((p) => KEPT.has(p.label)).length / here.length) * 100); }
  checked() { return this.all.filter((p) => p.ai).length; }
}
/** As they are sent: one short row of numbers per piece. */
export const rows = (l) => l.map((p) => [p.seen, p.turn, p.eyes, p.look, p.nod, p.open, p.posture, p.near, p.move]);
export const isKept = (label) => KEPT.has(label);
