// The record of the camera tracker: what happened, when, and for how long. Numbers only, never pictures.
export const KINDS = { posture: "Slouching", focus: "Looking away", down: "Head down", up: "Head up", sleepy: "Eyes closed", away: "Out of the frame" };
const LEAST = 4000, CLOSE = 2000, GAP = 6000, MOST = 80, NOD = 0.45;

/** Signs that last a few seconds become entries { k, ts, secs }. A short nod or a glance does not. */
export class Stretches {
  constructor() { this.reset(); }
  reset() { this.open = {}; this.done = []; this.last = 0; this.seen = 0; this.sum = { posture: 0, focus: 0 }; this.n = { posture: 0, focus: 0 }; }
  update({ found, posture, focus, nod, open }, now = Date.now()) {
    const step = this.last ? now - this.last : 0;
    if (step > GAP) for (const k of Object.keys(this.open)) this.close(k);      // the browser paused us: unknown, so not counted
    else if (found) this.seen += step;
    this.last = now;
    if (found) for (const [k, v] of [["posture", posture], ["focus", focus]]) if (v != null) { this.sum[k] += v; this.n[k]++; }
    const down = found && nod != null && nod > NOD, up = found && nod != null && nod < -NOD;
    const signs = { away: !found, down, up, posture: !down && found && posture != null && posture < 72, focus: found && focus != null && focus < 50, sleepy: found && open != null && open < 45 };
    for (const [k, on] of Object.entries(signs)) {
      const o = this.open[k];
      if (on) { if (o) o.to = now; else this.open[k] = { from: now, to: now }; }
      else if (o && now - o.to >= CLOSE) this.close(k);
    }
  }
  close(k) { const o = this.open[k]; delete this.open[k]; if (o && o.to - o.from >= LEAST) this.done.push({ k, ts: o.from, secs: Math.round((o.to - o.from) / 1000) }); if (this.done.length > MOST) this.done.shift(); }
  /**
   * The AI has looked at some pieces of 10 seconds: what it does not agree with goes, what it found in addition comes in.
   * Returns the times that turned out to be fine, so alerts from then can be taken back.
   */
  settle(pieces, size = 10_000) {
    const over = (e, p) => p.t < e.ts + e.secs * 1000 && p.t + size > e.ts, kind = { off: "focus", sleepy: "sleepy" };
    const wrong = { focus: (p) => p.label === "work" || p.label === "desk", sleepy: (p) => p.label !== "sleepy", posture: (p) => !p.slouch };
    this.done = this.done.filter((e) => { const l = wrong[e.k] && !e.ai ? pieces.filter((p) => p.ai && over(e, p)) : []; return !l.length || l.filter(wrong[e.k]).length * 2 <= l.length; });
    for (let i = 0; i < pieces.length; i++) {
      const k = pieces[i].ai && kind[pieces[i].label]; if (!k) continue;
      let j = i; while (pieces[j + 1]?.label === pieces[i].label && pieces[j + 1].t - pieces[j].t < size * 1.6) j++;
      const e = { k, ts: pieces[i].t, secs: Math.round((pieces[j].t + size - pieces[i].t) / 1000), ai: true };
      if (j > i && !this.done.some((d) => d.k === k && pieces.slice(i, j + 1).some((p) => over(d, p))) && !this.open[k]) this.done.push(e);
      i = j;
    }
    this.done = this.done.sort((a, b) => a.ts - b.ts).slice(-MOST);
    return Object.fromEntries(Object.entries(wrong).map(([k, no]) => [k, pieces.filter((p) => p.ai && no(p)).map((p) => [p.t, p.t + size])]));
  }
  /** Newest first, with what is still going on. */
  list() { return [...this.done, ...Object.entries(this.open).filter(([, o]) => o.to - o.from >= LEAST).map(([k, o]) => ({ k, ts: o.from, secs: Math.round((o.to - o.from) / 1000), now: true }))].sort((a, b) => b.ts - a.ts); }
  drop(kind) { delete this.open[kind]; const i = this.done.findLastIndex((e) => e.k === kind); if (i >= 0) this.done.splice(i, 1); }
  /** The session as it is saved. */
  entry(id) { const avg = (k) => (this.n[k] >= 5 ? Math.round(this.sum[k] / this.n[k]) : null); return { id, ts: id, secs: Math.round(this.seen / 1000), posture: avg("posture"), focus: avg("focus"), events: this.list().map(({ k, ts, secs, ai }) => (ai ? { k, ts, secs, ai } : { k, ts, secs })) }; }
}

export const howLong = (s) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`);
/** Totals of the last days for the report. */
export function trackWeek(list, now = Date.now(), days = 7) {
  const week = (Array.isArray(list) ? list : []).filter((t) => t?.id && now - t.ts < days * 864e5).sort((a, b) => b.ts - a.ts);
  const mean = (k) => { const l = week.filter((t) => t[k] != null), s = l.reduce((a, t) => a + t.secs, 0); return s ? Math.round(l.reduce((a, t) => a + t[k] * t.secs, 0) / s) : null; };
  const by = Object.fromEntries(Object.keys(KINDS).map((k) => { const e = week.flatMap((t) => (t.events || []).filter((x) => x.k === k)); return [k, { n: e.length, secs: e.reduce((a, x) => a + x.secs, 0) }]; }));
  return { week, secs: week.reduce((a, t) => a + t.secs, 0), posture: mean("posture"), focus: mean("focus"), kept: mean("kept"), by };
}
