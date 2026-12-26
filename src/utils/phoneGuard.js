// "Keep the phone down": the phone itself knows when it is picked up, because gravity changes direction.
// A camera can only guess from the shape, and a spectacle case or a can looks enough like a phone to fool it.
export const STILL_MS = 2000;    // lies flat and still this long: guarding
export const LIFT_MS = 700;      // tilted this long: it is in a hand, not a bump on the table
export const COUNT_MS = 5000;    // up this long: counts as a pick-up. A quick look at the time does not.
const TILT = 25, FLAT = 25, SHAKE = 6;   // degrees

const angle = (a, b) => {
  const d = (a.x * b.x + a.y * b.y + a.z * b.z) / (Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI;
};
const UP = { x: 0, y: 0, z: 1 };
const isFlat = (g) => { const a = angle(g, UP); return a < FLAT || a > 180 - FLAT; };   // face up or face down

export class PhoneGuard {
  constructor() { this.reset(); }
  reset() { this.state = "placing"; this.g = null; this.rest = null; this.t0 = 0; this.tilt0 = null; this.up0 = null; this.counted = false; this.last = 0; }

  /** @param g gravity reading {x,y,z}. @returns {{state:"placing"|"down"|"up", event:null|"lifted"|"counted"|"down"}} */
  push(g, now = Date.now()) {
    if (![g?.x, g?.y, g?.z].every(Number.isFinite)) return { state: this.state, event: null };
    const gap = this.last ? now - this.last : 0; this.last = now;
    const k = this.g && gap < 1000 ? 1 - Math.exp(-gap / 120) : 1;            // smooths footsteps and typing
    this.g = this.g ? { x: this.g.x + (g.x - this.g.x) * k, y: this.g.y + (g.y - this.g.y) * k, z: this.g.z + (g.z - this.g.z) * k } : { x: g.x, y: g.y, z: g.z };
    let event = null;

    if (this.state === "down") {
      if (angle(this.g, this.rest) < TILT) this.tilt0 = null;
      else if ((this.tilt0 ??= now) + LIFT_MS <= now) { this.state = "up"; this.up0 = this.tilt0; this.counted = false; this.t0 = 0; event = "lifted"; }
      return { state: this.state, event };
    }

    if (this.state === "up" && !this.counted && now - this.up0 >= COUNT_MS) { this.counted = true; event = "counted"; }
    if (!isFlat(this.g) || !this.rest || angle(this.g, this.rest) > SHAKE) { this.rest = { ...this.g }; this.t0 = now; }
    else if (now - this.t0 >= STILL_MS) { this.state = "down"; this.rest = { ...this.g }; this.tilt0 = null; return { state: "down", event: event ?? "down" }; }
    return { state: this.state, event };
  }

  /** Another app was opened while the phone is up: that is use, whatever the seconds say. */
  left() { if (this.state !== "up" || this.counted) return false; this.counted = true; return true; }
}
