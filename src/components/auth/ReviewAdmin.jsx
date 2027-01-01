import { useEffect, useState } from "react";
import { authFetch } from "../../utils/auth.js";

export default function ReviewAdmin({ onClose }) {
  const [list, setList] = useState(null);
  const [shown, setShown] = useState([]);              // already on the home page
  const [sure, setSure] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const r = await authFetch("/reviews/pending");
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Could not load");
      setList(j.reviews);
      const on = await authFetch("/reviews").then((x) => x.json()).catch(() => null);
      setShown(Array.isArray(on?.reviews) ? on.reviews : []);
    } catch (e) {
      setError(e.message);
      setList([]);
    }
  }
  const [use, setUse] = useState(null);
  useEffect(() => { load(); authFetch("/usage").then((r) => (r.ok ? r.json() : null)).then(setUse, () => {}); }, []);

  async function act(id, how) {
    const r = how === "approve"
      ? await authFetch(`/reviews/${id}/approve`, { method: "POST" })
      : await authFetch(`/reviews/${id}`, { method: "DELETE" });
    setSure("");
    if (r.ok) { const one = list?.find((x) => x.id === id); setList((l) => l.filter((x) => x.id !== id)); setShown((l) => (how === "approve" && one ? [one, ...l] : l.filter((x) => x.id !== id))); }
    else setError((await r.json().catch(() => ({}))).error || "Failed");
  }

  return (
    <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ra-title" style={{ maxWidth: 560 }}>
        <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        <h4 id="ra-title">Reviews and feedback</h4>
        <p className="auth-sub">Approve a review to show it on the home page. Problems and ideas are seen only by you.</p>
        {use && <details className="ra-item" style={{ marginBottom: ".8rem" }}><summary>{use.active} people active this week, {use.fresh} new, {use.accounts} accounts</summary><p className="auth-sub">Times each part was opened in the last 30 days with visits, without names:</p>{use.parts.map(([k, v]) => <div key={k} className="tk-row"><span>{k.replace("_", " ")}</span><b>{v}</b></div>)}</details>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        {list === null && <p className="auth-sub">Loading…</p>}
        {list && list.length === 0 && !error && <p className="auth-sub">Nothing waiting. All clear.</p>}
        <div style={{ display: "flex", flexDirection: "column", gap: ".7rem" }}>
          {list && list.map((r) => (
            <div key={r.id} className="ra-item">
              <div className="ra-top"><b>{r.name}</b>{r.kind === "review" ? <span>{"★".repeat(r.rating)}<i>{"★".repeat(5 - r.rating)}</i></span> : <span>{r.kind === "idea" ? "Idea" : "Problem"}</span>}</div>
              {(r.role || r.device) && <div className="ra-role">{r.role || [r.page, r.device, r.build].filter(Boolean).join(", ")}</div>}
              <p>{r.text}</p>
              <div className="ra-actions">
                {r.kind === "review" && <button className="btn-p" onClick={() => act(r.id, "approve")}>Approve</button>}
                <button className="btn-o" onClick={() => act(r.id, "delete")}>Delete</button>
                <small>{r.date ? new Date(r.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""}</small>
              </div>
            </div>
          ))}
        </div>
        {shown.length > 0 && <>
          <h4 style={{ margin: "1.4rem 0 .6rem" }}>On the home page now</h4>
          <div style={{ display: "flex", flexDirection: "column", gap: ".7rem" }}>
            {shown.map((r) => (
              <div key={r.id} className="ra-item">
                <div className="ra-top"><b>{r.name}</b><span>{"★".repeat(r.rating)}<i>{"★".repeat(5 - r.rating)}</i></span></div>
                {r.role && <div className="ra-role">{r.role}</div>}
                <p>{r.text}</p>
                <div className="ra-actions">
                  {sure === r.id ? <><button className="btn-p" onClick={() => act(r.id, "delete")}>Yes, delete it</button><button className="btn-o" onClick={() => setSure("")}>Keep it</button></> : <button className="btn-o" onClick={() => setSure(r.id)}>Delete</button>}
                  <small>{sure === r.id ? "It can't be brought back." : r.date ? new Date(r.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""}</small>
                </div>
              </div>
            ))}
          </div>
        </>}
      </div>
    </div>
  );
}
