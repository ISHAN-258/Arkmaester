import { useEffect, useState } from "react";

// Real reviews only: read from / written to a Google Sheet through Apps Script
// (apps-script/Code.gs). New reviews wait until the owner ticks "Approved".
// Set the Web app URL in Vercel as VITE_REVIEWS_URL, or paste it below.
const REVIEWS_URL = import.meta.env.VITE_REVIEWS_URL || "";

const initials = (n) => n.split(/\s+/).slice(0, 2).map((s) => s[0] || "").join("").toUpperCase();

function Stars({ n, size = ".9rem" }) {
  return <span className="rv-stars" style={{ fontSize: size }} aria-label={`${n} out of 5 stars`}>{"★".repeat(n)}<i>{"★".repeat(5 - n)}</i></span>;
}

export default function Reviews() {
  const [reviews, setReviews] = useState([]);
  const [state, setState] = useState(REVIEWS_URL ? "loading" : "off");
  const [form, setForm] = useState({ name: "", role: "", text: "", rating: 5, website: "" });
  const [hover, setHover] = useState(0);
  const [send, setSend] = useState({ busy: false, msg: "", ok: false });

  useEffect(() => {
    if (!REVIEWS_URL) return;
    let alive = true;
    fetch(REVIEWS_URL)
      .then((r) => r.json())
      .then((j) => { if (alive) { setReviews(Array.isArray(j.reviews) ? j.reviews : []); setState("ready"); } })
      .catch(() => alive && setState("error"));
    return () => { alive = false; };
  }, []);

  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;

  async function submit(e) {
    e.preventDefault();
    if (form.name.trim().length < 2 || form.text.trim().length < 5) {
      setSend({ busy: false, ok: false, msg: "Please write your name and a short review." });
      return;
    }
    if (!REVIEWS_URL) { setSend({ busy: false, ok: false, msg: "Reviews are not connected yet." }); return; }
    setSend({ busy: true, msg: "", ok: false });
    try {
      // text/plain keeps this a "simple" request, so Apps Script needs no CORS preflight
      const r = await fetch(REVIEWS_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(form) });
      const j = await r.json().catch(() => ({ ok: r.ok }));
      if (!j.ok) throw new Error(j.error || "Could not send");
      setForm({ name: "", role: "", text: "", rating: 5, website: "" });
      setSend({ busy: false, ok: true, msg: j.pending === false ? "Thanks! Your review is live." : "Thanks! Your review will appear after a quick check." });
    } catch (err) {
      setSend({ busy: false, ok: false, msg: err.message === "Failed to fetch" ? "Network problem — please try again." : err.message });
    }
  }

  const shown = hover || form.rating;

  return (
    <section className="rv-section">
      <div className="rv-head">
        <div className="sl" style={{ justifyContent: "center", display: "flex" }}>// REVIEWS</div>
        <h2>What users say.</h2>
        {reviews.length > 0 && (
          <div className="rv-summary"><Stars n={Math.round(avg)} size="1rem" /> <b>{avg.toFixed(1)}</b> · {reviews.length} review{reviews.length > 1 ? "s" : ""}</div>
        )}
      </div>

      <div className="rv-layout">
        <div className="rv-list">
          {state === "loading" && [0, 1, 2].map((i) => <div key={i} className="rv-card rv-skel" />)}
          {(state === "ready" || state === "error" || state === "off") && reviews.length === 0 && (
            <div className="rv-empty">
              <div className="rv-empty-ic" aria-hidden="true">✦</div>
              <h3>{state === "error" ? "Reviews couldn't load right now" : "No reviews yet"}</h3>
              <p>{state === "error" ? "Please refresh in a moment." : "ARKMaester is new. Used it for a study or work session? Be the first to share how it went."}</p>
            </div>
          )}
          {reviews.map((r, i) => (
            <article key={i} className="rv-card">
              <Stars n={r.rating} />
              <p>“{r.text}”</p>
              <div className="rv-who">
                <div className="rv-av">{initials(r.name)}</div>
                <div>
                  <div className="rv-name">{r.name}</div>
                  <div className="rv-role">{[r.role, r.date && new Date(r.date).toLocaleDateString("en-IN", { month: "short", year: "numeric" })].filter(Boolean).join(" · ")}</div>
                </div>
              </div>
            </article>
          ))}
        </div>

        <form className="rv-form" onSubmit={submit}>
          <h3>Share your experience</h3>
          <p className="rv-form-sub">Your review goes to the developer and appears here after a quick check.</p>
          <div className="rv-pick" role="radiogroup" aria-label="Your rating" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((s) => (
              <button key={s} type="button" role="radio" aria-checked={form.rating === s} aria-label={`${s} star${s > 1 ? "s" : ""}`}
                className={s <= shown ? "on" : ""} onMouseEnter={() => setHover(s)} onClick={() => setForm((f) => ({ ...f, rating: s }))}>★</button>
            ))}
            <span>{["", "Poor", "Okay", "Good", "Great", "Excellent"][shown]}</span>
          </div>
          <input className="ti" placeholder="Your name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={40} required />
          <input className="ti" placeholder="College / course / work (optional)" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} maxLength={60} />
          <textarea className="ti" rows={4} placeholder="What did ARKMaester help you with?" value={form.text} onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))} maxLength={400} required />
          <input className="rv-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))} placeholder="Website" />
          <div className="rv-count">{form.text.length}/400</div>
          <button className="btn-p" type="submit" disabled={send.busy}>{send.busy ? "Sending…" : "Submit review"}</button>
          {send.msg && <div className={`rv-msg${send.ok ? " ok" : ""}`} role="status">{send.msg}</div>}
        </form>
      </div>
    </section>
  );
}
