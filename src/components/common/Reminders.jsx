import { useEffect, useState } from "react";
import { pushAble, needsInstall, pushOn, turnPushOff, turnPushOn } from "../../utils/push.js";
/** The switch for reminders with the app closed. */
export default function Reminders({ className = "btn-o" }) {
  const [on, setOn] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  useEffect(() => { pushOn().then(setOn); }, []);
  if (!pushAble() && !needsInstall()) return null;
  const turn = async () => { setBusy(true); setErr(""); try { if (on) await turnPushOff(); else await turnPushOn(); setOn(!on); } catch (e) { setErr(e.message); } setBusy(false); };
  return <><button className={className} role="switch" aria-checked={on} disabled={busy} onClick={turn}>{busy ? "One moment…" : on ? "Reminders: on" : "Reminders: off"}</button>{err && <p className="suite-muted" role="alert">{err}</p>}</>;
}
