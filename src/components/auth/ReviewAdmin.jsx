import { useEffect, useState } from "react";
import { authFetch } from "../../utils/auth.js";

export default function ReviewAdmin({ onClose }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const r = await authFetch("/reviews/pending");
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Could not load");
      setList(j.reviews);
    } catch (e) {
      setError(e.message);
      setList([]);
    }
  }
  useEffect(() => { load(); }, []);

  async function act(id, how) {
    const r = how === "approve"
      ? await authFetch(`/reviews/${id}/approve`, { method: "POST" })
      : await authFetch(`/reviews/${id}`, { method: "DELETE" });
    if (r.ok) setList((l) => l.filter((x) => x.id !== id));
    else setError((await r.json().catch(() => ({}))).error || "Failed");
  }

  return (
    <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ra-title" style={{ maxWidth: 560 }}>
        <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        <h4 id="ra-title">Review requests</h4>
        <p className="auth-sub">New reviews wait here. Approve to show them on the home page, or delete.</p>
        {error && <div className="auth-error" role="alert">{error}</div>}
        {list === null && <p className="auth-sub">Loading…</p>}
        {list && list.length === 0 && !error && <p className="auth-sub">No pending reviews. All clear.</p>}
        <div style={{ display: "flex", flexDirection: "column", gap: ".7rem" }}>
          {list && list.map((r) => (
            <div key={r.id} className="ra-item">
              <div className="ra-top"><b>{r.name}</b><span>{"★".repeat(r.rating)}<i>{"★".repeat(5 - r.rating)}</i></span></div>
              {r.role && <div className="ra-role">{r.role}</div>}
              <p>{r.text}</p>
              <div className="ra-actions">
                <button className="btn-p" onClick={() => act(r.id, "approve")}>Approve</button>
                <button className="btn-o" onClick={() => act(r.id, "delete")}>Delete</button>
                <small>{r.date ? new Date(r.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""}</small>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
