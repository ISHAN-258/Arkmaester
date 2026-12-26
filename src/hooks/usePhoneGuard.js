import { useCallback, useEffect, useRef, useState } from "react";
import { PhoneGuard } from "../utils/phoneGuard.js";
import { sfxWarn } from "../utils/audio.js";

/** @param counting () => true only while a focus round is running: a break is a break. */
export function usePhoneGuard({ counting, onPickup }) {
  const [on, setOn] = useState(false), [state, setState] = useState("placing"), [count, setCount] = useState(0), [err, setErr] = useState("");
  const guard = useRef(new PhoneGuard()), live = useRef({});
  useEffect(() => { live.current = { counting, onPickup }; });

  useEffect(() => {
    if (!on) return;
    const g = guard.current; g.reset();
    let lock, over = false, heard = false;
    const pickup = () => { if (!live.current.counting()) return; setCount((n) => n + 1); live.current.onPickup?.({ type: "phone", ts: Date.now() }); };
    const move = (e) => {
      const a = e.accelerationIncludingGravity;
      if (a?.z == null) return;
      heard = true;
      const { state: s, event } = g.push(a);
      setState(s);
      if (event === "lifted" && live.current.counting()) { sfxWarn(); navigator.vibrate?.([120, 80, 120]); }
      if (event === "counted") pickup();
    };
    const wake = () => navigator.wakeLock?.request("screen").then((l) => { if (over) l.release(); else lock = l; }, () => {});
    const seen = () => { if (document.visibilityState === "visible") wake(); else if (g.left()) pickup(); };
    const deaf = setTimeout(() => { if (!heard) { setErr("This phone does not let the browser feel movement, so pick-ups can't be noticed here."); setOn(false); } }, 3000);
    window.addEventListener("devicemotion", move); document.addEventListener("visibilitychange", seen); wake();
    document.documentElement.classList.add("guard-on");
    return () => { over = true; clearTimeout(deaf); lock?.release?.(); window.removeEventListener("devicemotion", move); document.removeEventListener("visibilitychange", seen); document.documentElement.classList.remove("guard-on"); };
  }, [on]);

  const start = useCallback(async () => {
    setErr(""); setCount(0); setState("placing");
    try {                                                            // iPhones ask first
      if (typeof DeviceMotionEvent !== "undefined" && DeviceMotionEvent.requestPermission && (await DeviceMotionEvent.requestPermission()) !== "granted") { setErr("Motion access is blocked. Allow motion sensors for this site in your browser settings, then press Start again."); return false; }
    } catch { setErr("Motion access could not be asked for. Try again."); return false; }
    setOn(true); return true;
  }, []);
  return { on, state, count, err, start, stop: useCallback(() => setOn(false), []) };
}
