// "Install the app": Chrome and Edge give us an event to use later, iPhones need the Share menu.
import { useEffect, useState } from "react";
let saved = null;
const EVT = "ark-install";
const tell = () => window.dispatchEvent(new Event(EVT));
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); saved = e; tell(); });
  window.addEventListener("appinstalled", () => { saved = null; tell(); });
}
const installed = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function useInstall() {
  const [, redraw] = useState(0);
  useEffect(() => { const f = () => redraw((n) => n + 1); window.addEventListener(EVT, f); return () => window.removeEventListener(EVT, f); }, []);
  const how = installed() ? "" : saved ? "button" : isIos() ? "ios" : "";
  return { how, install: async () => { if (!saved) return; const e = saved; saved = null; await e.prompt(); await e.userChoice.catch(() => {}); tell(); } };
}
