// Decides when to speak up. The phone is not looked for here, see phoneGuard.js. A wrong alert costs more trust than a missed one, so every sign has to last.
export const HOLD_MS = { away: 15000, posture: 10000, focus: 20000, sleepy: 8000 };
export const REPEAT_MS = 60000;   // the same thing is not said again for a minute
const GAP_MS = 5000;              // the browser paused us: what happened in between is unknown
const ORDER = ["away", "sleepy", "posture", "focus"];

export class FocusJudge {
  constructor() { this.reset(); }
  reset() { this.since = {}; this.said = {}; this.muted = new Set(); this.last = 0; }
  /** "That is wrong": do not say this again until the camera is started again. */
  mute(kind) { this.muted.add(kind); delete this.since[kind]; }

  /** @returns {{ issue: string|null, say: string|null }} issue: what is true now. say: what to announce now. */
  update({ found, posture, focus, open }, now = Date.now()) {
    if (now - this.last > GAP_MS) this.since = {};
    this.last = now;
    const signs = { away: !found, posture: posture != null && posture < 65, focus: focus != null && focus < 50, sleepy: !!found && open != null && open < 45 };
    for (const k of ORDER) { if (!signs[k] || this.muted.has(k)) delete this.since[k]; else this.since[k] ??= now; }
    const issue = ORDER.find((k) => this.since[k] !== undefined && now - this.since[k] >= HOLD_MS[k]) ?? null;
    if (!issue || now - (this.said[issue] ?? -Infinity) < REPEAT_MS) return { issue, say: null };
    this.said[issue] = now;
    return { issue, say: issue };
  }
}
