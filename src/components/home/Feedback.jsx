import { useState } from "react";
import env from "../../config/env.js";
import { getAuthUser } from "../../utils/auth.js";
/** A problem or an idea, sent privately to the maker. */
export default function Feedback() {
  const [open, setOpen] = useState(false), [kind, setKind] = useState("problem"), [text, setText] = useState(""), [s, setS] = useState({ busy: false, msg: "", ok: false });
  async function send(e) {
    e.preventDefault(); setS({ busy: true, msg: "", ok: false });
    try {
      const r = await fetch(`${env.API_BASE_URL.replace(/\/$/, "")}/reviews/feedback`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, text, name: getAuthUser()?.name || "", page: `${window.innerWidth}x${window.innerHeight}`, build: __BUILD__ }), signal: AbortSignal.timeout(20e3) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "It could not be sent. Please try again.");
      setText(""); setS({ busy: false, ok: true, msg: "Sent. Thank you, this helps a lot." });
    } catch (err) { setS({ busy: false, ok: false, msg: err.name === "TimeoutError" || err instanceof TypeError ? "No internet, or the server is slow. Your text is still here, try again." : err.message }); }
  }
  return (
    <section className="suite-card fb">
      <div className="home-head"><h3>Something broken, or an idea?</h3>{!open && <button className="link" onClick={() => setOpen(true)}>Tell the maker</button>}</div>
      {!open ? <p className="suite-muted">ARKMaester is new and being tested. One line is enough.</p> : (
        <form onSubmit={send}>
          <div className="seg" role="group" aria-label="What is it"><button type="button" className={kind === "problem" ? "on" : ""} aria-pressed={kind === "problem"} onClick={() => setKind("problem")}>A problem</button><button type="button" className={kind === "idea" ? "on" : ""} aria-pressed={kind === "idea"} onClick={() => setKind("idea")}>An idea</button></div>
          <textarea className="ti" rows={4} maxLength={1500} required aria-label="Your message" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === "problem" ? "What did you press, and what happened?" : "What should it do?"} />
          <button className="btn-p" disabled={s.busy}>{s.busy ? "Sending…" : "Send privately"}</button>
        </form>)}
      {s.msg && <p className={`rv-msg${s.ok ? " ok" : ""}`} role="status">{s.msg}</p>}
    </section>
  );
}
