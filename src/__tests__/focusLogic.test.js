import { describe, it, expect } from "vitest";
import { FocusJudge } from "../utils/focusLogic.js";
import { isHandheld } from "../utils/device.js";

const fine = { found: true, posture: 95, focus: 95, phone: false };
const run = (j, sign, from, secs) => { const said = []; let r; for (let s = from; s < from + secs; s++) { r = j.update({ ...fine, ...sign }, 1e6 + s * 1000); if (r.say) said.push(r.say); } return { said, issue: r.issue }; };

describe("FocusJudge", () => {
  it("says nothing while all is fine", () => expect(run(new FocusJudge(), {}, 0, 300)).toEqual({ said: [], issue: null }));
  it("ignores a short slouch or glance", () => {
    const j = new FocusJudge();
    expect(run(j, { posture: 30 }, 0, 8).said).toEqual([]);
    expect(run(j, {}, 8, 2).said).toEqual([]);
    expect(run(j, { focus: 20 }, 10, 18).said).toEqual([]);
  });
  it("speaks once for a slouch that lasts, and not again within a minute", () => expect(run(new FocusJudge(), { posture: 30 }, 0, 50).said).toEqual(["posture"]));
  it("clears as soon as it is over", () => { const j = new FocusJudge(); run(j, { posture: 30 }, 0, 20); expect(run(j, {}, 20, 1).issue).toBe(null); });
  it("does not guess across a pause of the browser", () => {
    const j = new FocusJudge(); j.update({ ...fine, posture: 30 }, 1e6);
    expect(j.update({ ...fine, posture: 30 }, 1e6 + 60000).say).toBe(null);
  });
  it("stays silent about what the person called wrong, but not about the rest", () => {
    const j = new FocusJudge(); run(j, { phone: true }, 0, 2); j.mute("phone");
    expect(run(j, { phone: true }, 2, 200)).toEqual({ said: [], issue: null });
    expect(run(j, { found: false }, 202, 20).said).toEqual(["away"]);
  });
});

describe("isHandheld", () => {
  const win = (coarse) => ({ matchMedia: () => ({ matches: coarse }) });
  it("knows phones, tablets and laptops apart", () => {
    expect(isHandheld({ userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel)" }, win(true))).toBe(true);
    expect(isHandheld({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 5 }, win(false))).toBe(true);
    expect(isHandheld({ userAgent: "Mozilla/5.0 (X11; Linux x86_64)" }, win(true))).toBe(true);
    expect(isHandheld({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64)", maxTouchPoints: 10 }, win(false))).toBe(false);
    expect(isHandheld({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 0 }, win(false))).toBe(false);
  });
});
