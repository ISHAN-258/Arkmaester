// What the camera tracker measured during the running round, so it can be saved with it. Numbers only, never pictures.
let sum = { posture: 0, focus: 0 }, n = { posture: 0, focus: 0 };
export function resetFocusStats() { sum = { posture: 0, focus: 0 }; n = { posture: 0, focus: 0 }; }
export function noteFocus(m) { for (const k of ["posture", "focus"]) if (Number.isFinite(m[k])) { sum[k] += m[k]; n[k]++; } }
/** Averages, only when there is enough to be fair. */
export function takeFocusStats(least = 20) {
  const out = {}; if (n.posture >= least) out.avgPosture = Math.round(sum.posture / n.posture); if (n.focus >= least) out.avgFocus = Math.round(sum.focus / n.focus);
  resetFocusStats(); return out;
}
