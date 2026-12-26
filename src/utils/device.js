/** Phone or tablet: held in the hand, so a camera that looks for "a phone in the hand" makes no sense there. */
export function isHandheld(nav = navigator, win = window) {
  if (nav.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || "")) return true;
  if (/Macintosh/.test(nav.userAgent || "") && nav.maxTouchPoints > 1) return true;   // iPad says it is a Mac
  return !!win.matchMedia?.("(pointer: coarse)")?.matches;                             // phone set to "desktop site"
}
