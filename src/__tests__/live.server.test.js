// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toSet, view } from "../../server/routes/live.js";

describe("laptop and phone joined", () => {
  it("keeps only known fields and sane numbers", () => {
    expect(toSet({ timer: { mode: "x", running: true }, phone: { state: "$where" } })).toEqual({});
    expect(toSet({ timer: { mode: "focus", running: "yes", left: 1e9, $set: 1 }, phone: { state: "up", count: -4 } }, 5)).toEqual({
      "value.timer": { mode: "focus", running: false, left: 86400, at: 5 }, "value.phone": { state: "up", count: 0, at: 5 } });
    expect(toSet(null)).toEqual({});
  });
  it("counts down by the server clock and stops at the end, even if the laptop was closed", () => {
    const value = { timer: { mode: "focus", running: true, left: 60, at: 0 } };
    expect(view(value, 10e3).timer).toMatchObject({ running: true, left: 50 });
    expect(view(value, 61e3).timer).toMatchObject({ running: false, left: 0 });
    expect(view({ timer: { ...value.timer, running: false } }, 61e3).timer.left).toBe(60);
    expect(view(undefined)).toEqual({ timer: null, phone: null });
  });
});
