import Icon from "../common/Icon.jsx";
import { useEffect, useState } from "react";
import env from "../../config/env.js";
import { createPortal } from "react-dom";
import ReviewAdmin from "../auth/ReviewAdmin.jsx";
import { authFetch, refreshMe } from "../../utils/auth.js";

// Real reviews only, stored in MongoDB through /api/reviews.
// New reviews stay hidden until the admin approves them (Admin panel: top of the home page, or next to the account button).
const REVIEWS_URL = `${env.API_BASE_URL.replace(/\/$/, "")}/reviews`;

const initials = (n) => n.split(/\s+/).slice(0, 2).map((s) => s[0] || "").join("").toUpperCase();

function Stars({ n, size = ".9rem" }) {
  return <span className="rv-stars" role="img" style={{ fontSize: size }} aria-label={`${n} out of 5 stars`}>{"★".repeat(n)}<i>{"★".repeat(5 - n)}</i></span>;
}

export default function Reviews() {
  const [reviews, setReviews] = useState([]);
  const [state, setState] = useState(REVIEWS_URL ? "loading" : "off");
  const [form, setForm] = useState({ name: "", role: "", text: "", rating: 5, website: "" });
  const [writing, setWriting] = useState(false);       // on a phone the form opens with a button
  const [hover, setHover] = useState(0);
  const [send, setSend] = useState({ busy: false, msg: "", ok: false });

  const [waiting, setWaiting] = useState(null);         // number of pending reviews; null = not the admin
  const [admin, setAdmin] = useState(false);
  const [sure, setSure] = useState("");                 // the review the admin is about to delete
  const [round, setRound] = useState(0);                // reload after the admin is done
  useEffect(() => {
    let alive = true;
    (async () => {
      const me = await refreshMe();
      if (!me?.isAdmin) return;
      const j = await authFetch("/reviews/pending").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (alive) setWaiting(j?.reviews?.length ?? 0);
    })();
    return () => { alive = false; };
  }, [round]);

  useEffect(() => {
    if (!REVIEWS_URL) return;
    let alive = true;
    fetch(REVIEWS_URL)
      .then((r) => r.json())
      .then((j) => { if (alive) { setReviews(Array.isArray(j.reviews) ? j.reviews : []); setState("ready"); } })
      .catch(() => alive && setState("error"));
    return () => { alive = false; };
  }, [round]);

  async function remove(id) {
    const r = await authFetch(`/reviews/${id}`, { method: "DELETE" }).catch(() => null);
    setSure("");
    if (r?.ok) setReviews((l) => l.filter((x) => x.id !== id));
    else window.alert("Could not delete it. Check your internet and try again.");
  }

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
      const r = await fetch(REVIEWS_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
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
        <h2>What people say</h2>
        {reviews.length > 0 && (
          <div className="rv-summary"><Stars n={Math.round(avg)} size="1rem" /> <b>{avg.toFixed(1)}</b> · {reviews.length} review{reviews.length > 1 ? "s" : ""}</div>
        )}
        {waiting !== null && (
          <button className="btn-p rv-admin" onClick={() => setAdmin(true)}>Admin panel{waiting ? ` (${waiting})` : ""}</button>
        )}
        {admin && createPortal(<ReviewAdmin onClose={() => { setAdmin(false); setRound((n) => n + 1); }} />, document.body)}
      </div>

      <div className="rv-layout">
        <div className="rv-list">
          {state === "loading" && [0, 1, 2].map((i) => <div key={i} className="rv-card rv-skel" />)}
          {(state === "ready" || state === "error" || state === "off") && reviews.length === 0 && (
            <div className="rv-empty">
              <div className="rv-empty-ic" aria-hidden="true"><Icon name="chat" size={24} /></div>
              <h3>{state === "error" ? "Reviews couldn't load right now" : "No reviews yet"}</h3>
              <p>{state === "error" ? "Please refresh in a moment." : "ARKMaester is new. Used it for a study or work session? Be the first to share how it went."}</p>
            </div>
          )}
          {reviews.map((r, i) => (
            <article key={r.id || i} className="rv-card">
              <Stars n={r.rating} />
              <p>“{r.text}”</p>
              <div className="rv-who">
                <div className="rv-av">{initials(r.name)}</div>
                <div>
                  <div className="rv-name">{r.name}</div>
                  <div className="rv-role">{[r.role, r.date && new Date(r.date).toLocaleDateString("en-IN", { month: "short", year: "numeric" })].filter(Boolean).join(" · ")}</div>
                </div>
              </div>
              {waiting !== null && r.id && <div className="ra-actions">{sure === r.id
                ? <><button className="btn-p" onClick={() => remove(r.id)}>Yes, delete it</button><button className="btn-o" onClick={() => setSure("")}>Keep it</button><small>It can't be brought back.</small></>
                : <button className="btn-o" onClick={() => setSure(r.id)}>Delete</button>}</div>}
            </article>
          ))}
        </div>

        {!writing && <button className="btn-p rv-open" onClick={() => setWriting(true)}>Write a review</button>}
        <form className={`rv-form${writing ? " open" : ""}`} onSubmit={submit}>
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
