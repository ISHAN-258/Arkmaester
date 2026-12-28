import { useCallback, useEffect, useState } from "react";
import { authFetch } from "../../utils/auth.js";
import Avatar from "../common/Avatar.jsx";
import { hm } from "./RankPage.jsx";

const call = async (path, body) => { const r = await authFetch(`/groups${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "The server did not answer. Wait a minute and try again."); return j; };
/** Friends who study together: who is at it right now, and how long this week. */
export default function Groups({ code: start = "" }) {
  const [list, setList] = useState(null), [form, setForm] = useState(start ? "join" : ""), [text, setText] = useState(start), [ask, setAsk] = useState(null), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const load = useCallback(() => call("").then((j) => setList(j.groups), (e) => setErr(e.message)), []);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 30e3); return () => clearInterval(t); }, [load]);
  const run = async (job) => { setErr(""); try { await job(); } catch (e) { setErr(e instanceof TypeError ? "No internet. Try again in a moment." : e.message); } };
  const submit = (e) => { e.preventDefault(); run(async () => {
    if (form === "new") { await call("", { name: text }); setForm(""); setText(""); return load(); }
    if (!ask) return setAsk(await call("/peek", { code: text }));
    await call("/join", { code: text }); setForm(""); setText(""); setAsk(null); load();
  }); };
  const invite = async (g) => { const url = `${window.location.origin}/?group=${g.code}`; try { if (navigator.share) await navigator.share({ title: "ARKMaester", text: `Join my study group “${g.name}”`, url }); else { await navigator.clipboard.writeText(url); setMsg("Link copied"); setTimeout(() => setMsg(""), 2000); } } catch { /* closed */ } };
  return (
    <section className="suite-card groups">
      <h3>Friends</h3>
      {err && <div className="ab bad" role="alert">{err}</div>}
      {list?.length === 0 && !form && <p className="suite-muted">Make a group and send the link. You see who is studying right now, and they see you.</p>}
      {list?.map((g) => (
        <div key={g.code} className="group"><div className="exam-head"><b translate="no">{g.name}</b><button className="link" onClick={() => invite(g)}>{msg || "Invite"}</button></div>
          <ul>{g.members.map((m) => <li key={m.id}><Avatar group={!m.me} id={m.me ? "" : m.id} name={m.name} photo={m.photo} /><span><b translate="no">{m.name}</b><small className={m.now ? "on" : ""}>{m.now ? `Studying, ${m.now} min left` : `${hm(m.today)} today`}</small></span><strong>{hm(m.week)}</strong></li>)}</ul>
          <button className="link quiet" onClick={() => { if (window.confirm(`Leave “${g.name}”?`)) run(async () => { await call("/leave", { code: g.code }); load(); }); }}>Leave group</button></div>
      ))}
      {form ? (
        <form onSubmit={submit}>
          <input className="ti" autoFocus required value={text} maxLength={form === "new" ? 40 : 12} onChange={(e) => { setText(e.target.value); setAsk(null); }} placeholder={form === "new" ? "Name of the group" : "Group code"} aria-label={form === "new" ? "Name of the group" : "Group code"} />
          {ask && <p>Join “<span translate="no">{ask.name}</span>”? Its {ask.members} members will see your name, photo, study time and when you are studying.</p>}
          <div className="exam-acts"><button className="btn-p">{form === "new" ? "Make group" : ask ? "Yes, join" : "Continue"}</button><button type="button" className="btn-o" onClick={() => { setForm(""); setText(""); setAsk(null); }}>Cancel</button></div>
        </form>
      ) : list && list.length < 5 && <div className="exam-acts"><button className="btn-o" onClick={() => setForm("new")}>New group</button><button className="btn-o" onClick={() => setForm("join")}>I have a code</button></div>}
    </section>
  );
}
