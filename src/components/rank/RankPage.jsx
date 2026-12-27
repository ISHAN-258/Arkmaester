import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { authFetch, getAuthUser } from "../../utils/auth.js";
import { useApp } from "../../context/AppContext.jsx";
import Avatar from "../common/Avatar.jsx";
import Groups from "./Groups.jsx";
import AuthModal from "../auth/AuthModal.jsx";

export const hm = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
const post = (path, body) => authFetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const RULES = [
  ["Every minute of a finished round", "1 point"],
  ["Rounds of 25 minutes or more", "minutes × 1.25"],
  ["Rounds of 50 minutes or more", "minutes × 1.5"],
  ["A flashcard you remembered", "2 points"],
  ["A practice question you got right", "3 points"],
  ["A card or question you missed", "1 point"],
  ["Every day in a row", "+10% on that day, up to × 1.5"],
];

export default function RankPage() {
  const user = getAuthUser(), { setPage } = useApp();
  const [by, setBy] = useState("week"), [data, setData] = useState(null), [err, setErr] = useState(""), [login, setLogin] = useState(false), [busy, setBusy] = useState(false);
  const signedIn = !!user;
  const [invited] = useState(() => { try { const c = localStorage.getItem("ark:group") || ""; if (user) localStorage.removeItem("ark:group"); return c; } catch { return ""; } });

  const load = useCallback(async () => {
    try {
      const r = await authFetch(`/rank?by=${by}`), j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "The leaderboard cannot be reached right now.");
      setData({ ...j, by }); setErr("");
    } catch (e) { setErr(e instanceof TypeError ? "No internet. Try again in a moment." : e.message); }
  }, [by]);
  // Live: asks again every 30 seconds while the page is being looked at
  useEffect(() => {
    if (!signedIn) return;
    load();
    const again = () => { if (document.visibilityState === "visible") load(); };
    const timer = setInterval(again, 30e3); document.addEventListener("visibilitychange", again);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", again); };
  }, [signedIn, load]);

  async function choose(show, photo) {
    setBusy(true);
    try { const r = await post("/rank/settings", { show, photo }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Could not save. Try again."); await load(); }
    catch (e) { setErr(e instanceof TypeError ? "No internet. Try again in a moment." : e.message); }
    setBusy(false);
  }
  const takeDown = async (p) => { if (window.confirm(`Remove the photo of ${p.name}?`)) { await post(`/rank/photo/${p.id}/remove`, {}); load(); } };

  const me = data?.me, ready = data?.by === by;
  return (
    <div className="page suite-page rank">
      <div className="page-header">
        <h2 className="page-title">Rank <span className="testing">Still in testing</span></h2>
        <p className="page-sub">Points for the time you study and the answers you give. A new week starts every Monday.</p>
      </div>
      {!signedIn ? (
        <div className="suite-card"><h3>Log in to see your rank</h3><p className="suite-muted">Points are counted from the work saved in your account.</p><button className="btn-p" style={{ marginTop: ".9rem" }} onClick={() => setLogin(true)}>Log in</button>
          {login && createPortal(<AuthModal onClose={() => setLogin(false)} />, document.body)}</div>
      ) : (
        <>
          <Groups code={invited} />
          <div className="seg" role="group" aria-label="Period">{[["week", "This week"], ["month", "This month"]].map(([id, l]) => <button key={id} className={by === id ? "on" : ""} aria-pressed={by === id} onClick={() => setBy(id)}>{l}</button>)}</div>
          {err && <div className="ab bad" role="alert">{err}</div>}
          {!me ? !err && <p className="suite-muted">Counting your points…</p> : (
            <>
              <section className="suite-card rank-me" style={{ opacity: ready ? 1 : .5 }}>
                <div className="rank-place"><strong translate="no">{me.place ? `#${me.place}` : "–"}</strong><span>{!me.place ? "Finish a round to get your first points" : me.show ? "your rank" : "would be your rank"}</span></div>
                <div className="stat-row">
                  <div><span>{me.points}</span><small>points</small></div>
                  <div><span>{hm(me.mins)}</span><small>studied</small></div>
                  <div><span>{me.answers}</span><small>answers given</small></div>
                  <div><span>{me.streak}</span><small>{me.streak > 1 ? `days in a row, × ${me.times.toFixed(1)}` : "day in a row"}</small></div>
                </div>
                <div className="rank-choice">
                  <label><input type="checkbox" checked={me.show} disabled={busy} onChange={(e) => choose(e.target.checked, false)} /><span><b>Show me on the leaderboard</b>Everyone who uses ARKMaester can then see your first name, points and study time. Untick it and you are gone at once.</span></label>
                  {me.show && (user.photo ? <label><input type="checkbox" checked={me.showPhoto} disabled={busy} onChange={(e) => choose(true, e.target.checked)} /><span><b>Show my photo there too</b></span></label>
                    : <p className="suite-muted">To show a photo there, add one from the account menu first.</p>)}
                </div>
              </section>

              <section className="suite-card">
                <h3>Leaderboard</h3>
                {data.list.length === 0 ? <p className="suite-muted">Nobody is here yet. Tick the box above and be the first.</p> : (
                  <ol className="rank-list" style={{ opacity: ready ? 1 : .5 }}>
                    {data.list.map((p) => (
                      <li key={p.id} className={`${p.me ? "me" : ""}${p.place <= 3 ? ` top${p.place}` : ""}`}>
                        <i>{p.place}</i><Avatar id={p.id} name={p.name} photo={p.photo} />
                        <b><span translate="no">{p.name}</span>{p.me && <small>you</small>}{data.admin && !!p.photo && <button className="link" onClick={() => takeDown(p)}>Remove photo</button>}</b>
                        <span>{hm(p.mins)}</span><strong>{p.points}<small> pts</small></strong>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
              <details className="suite-card rank-rules"><summary>How points are counted</summary>
                <dl>{RULES.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
                <p className="suite-muted">At most 12 hours, 100 cards and 60 questions count in one day. The same question counts once. This feature is still in testing, so the rules can change.</p>
              </details>
              <button className="btn-o" onClick={() => setPage("study")}>Start a round</button>
            </>
          )}
        </>
      )}
    </div>
  );
}
