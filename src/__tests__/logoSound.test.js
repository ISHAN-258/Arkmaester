import { describe, expect, it } from "vitest";
import { NOTES, playLogoSound, schedule, setLogoSound } from "../utils/logoSound.js";

const fake = () => { const starts = []; const p = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }); const n = () => ({ connect() {}, gain: p(), frequency: p(), start: (t) => starts.push(t), stop() {} }); return { starts, currentTime: 5, destination: {}, createGain: n, createBiquadFilter: n, createOscillator: n }; };
describe("logo sound", () => {
  it("plays each note at its moment, and leaves out the ones that are over", () => {
    const a = fake(); schedule(a); expect(new Set(a.starts)).toEqual(new Set(NOTES.map((n) => 5 + n[0])));
    const b = fake(); schedule(b, 1); expect(b.starts).toHaveLength(4 * 3); expect(Math.min(...b.starts)).toBeCloseTo(5.345);
  });
  it("is silent when switched off or when the browser has no sound", () => {
    let made = 0; window.AudioContext = class { constructor() { made++; } };
    setLogoSound(false); playLogoSound()(); expect(made).toBe(0);
    delete window.AudioContext; setLogoSound(true); expect(() => playLogoSound()()).not.toThrow();
  });
});
