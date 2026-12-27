// Chrome keeps "Desktop site" per website, and the installed app shares that switch: turn it on in the browser and the app is
// drawn as a tiny laptop page. The page itself cannot switch it off. So the installed app then draws itself in a frame as wide as
// the phone really is, and enlarges that frame to fill the screen: inside, everything is the normal phone app.
export function frameFor(win = window) {
  const { screen, innerWidth: w, innerHeight: h } = win, mq = (q) => !!win.matchMedia?.(q).matches;
  if (win.top !== win.self || !(mq("(display-mode: standalone)") || mq("(display-mode: fullscreen)") || mq("(display-mode: minimal-ui)"))) return null;
  if (!mq("(pointer: coarse)") || Math.min(screen.width, screen.height) > 600) return null;      // a phone, not a tablet or laptop
  const real = w > h ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  if (w < real * 1.25) return null;                                                               // drawn at its true size: nothing to do
  const k = w / real;
  return { k, width: real, height: Math.round(h / k) };
}

/** Returns true when the app is running inside the frame instead of here. */
export function startPhoneFrame(root) {
  if (!frameFor()) return false;
  const el = document.createElement("iframe");
  el.title = "ARKMaester"; el.src = window.location.href; el.allow = "microphone; camera; clipboard-write; screen-wake-lock; accelerometer; gyroscope; web-share; autoplay";
  const fit = () => {
    const f = frameFor(); if (!f) return window.location.reload();                                // the switch was turned off again
    Object.assign(el.style, { position: "fixed", left: 0, top: 0, border: 0, width: `${f.width}px`, height: `${f.height}px`, transform: `scale(${f.k})`, transformOrigin: "0 0" });
  };
  fit(); window.addEventListener("resize", fit);
  document.body.style.overflow = "hidden"; root.replaceWith(el);
  return true;
}
