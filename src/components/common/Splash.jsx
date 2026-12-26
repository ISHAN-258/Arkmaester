import { useEffect, useState } from "react";
import Mark from "./Mark.jsx";

const seen = () => { try { return !!sessionStorage.getItem("ark-splash"); } catch { return true; } };
const still = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/** The logo plays once each time the app is opened. The app loads behind it; a tap skips it. */
export default function Splash() {
  const [on, setOn] = useState(() => !seen() && !still());
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(false), 2600);
    try { sessionStorage.setItem("ark-splash", "1"); } catch { /* private window */ }
    return () => clearTimeout(t);
  }, [on]);
  return on ? <div className="splash" onPointerDown={() => setOn(false)} aria-hidden="true"><Mark size={190} play /><b>ARKMaester</b></div> : null;
}
