import { useCallback, useEffect, useMemo, useState } from "react";
import { memberWeek, reportText, hrs, span } from "../../utils/report.js";
import { loadList, saveList } from "../../utils/mode.js";
import { csvCell, downloadBlob } from "../../utils/export.js";
import { todayStr } from "../../utils/helpers.js";
import { orgCall } from "../../utils/org.js";

const words = (kind) => (kind === "office" ? { one: "employee", many: "employees", time: "Focused work", group: "Team" } : { one: "student", many: "students", time: "Study time", group: "Batch" });

function useMembers() {
  const [state, set] = useState({ list: null, error: "" });
  const load = useCallback(() => orgCall("/members").then(
    (d) => set({ list: d.members.map((m) => ({ ...m, week: memberWeek(m), last: m.sessions.reduce((a, s) => (s.date > a ? s.date : a), "") })), error: "" }),
    (e) => set({ list: null, error: e.message })), []);
  useEffect(() => { load(); }, [load]);
  return [state, load];
}
const batchesOf = (list) => [...new Set(list.map((m) => m.batch).filter(Boolean))].sort();
const quiet = (m) => { const at = m.last ? new Date(m.last) : new Date(m.joinedAt || Date.now()); return Date.now() - at > 3 * 864e5; };

export function Bars({ week }) {
  const max = Math.max(1, ...week.perDay.map((d) => d.secs));
  if (!week.totalSecs) return <p className="suite-muted">No sessions in the last 7 days.</p>;
  return <div className="bars hours" aria-label="Hours per day">{week.perDay.map((d) => <div key={d.str} className="bar-col" title={`${d.label}: ${hrs(d.secs)} h`}><span>{d.secs ? span(d.secs) : ""}</span><div className="bar" style={{ height: `${(d.secs / max) * 72}%` }} /><small>{d.label}</small></div>)}</div>;
}

function Invite({ org, reload }) {
  const [note, setNote] = useState("");
  const link = `${window.location.origin}/?join=${org.code}`;
  const copy = async (v, what) => { try { await navigator.clipboard.writeText(v); setNote(`${what} copied`); } catch { setNote("Could not copy. Select it by hand."); } setTimeout(() => setNote(""), 2000); };
  return (
    <div className="suite-card invite">
      <div><small>Join code</small><strong className="code">{org.code.slice(0, 4)} {org.code.slice(4)}</strong></div>
      <div className="res-actions">
        <button className="btn-p" onClick={() => copy(link, "Link")}>Copy invite link</button>
        <button className="btn-o" onClick={() => copy(org.code, "Code")}>Copy code</button>
        <button className="btn-ghost" onClick={async () => { if (window.confirm("Make a new code? The old code and link stop working. People already in stay in.")) { try { await orgCall("/code", {}); reload(); } catch (e) { setNote(e.message); } } }}>New code</button>
      </div>
      <p className="suite-muted" role="status">{note || "Anyone who joins with it shows up on this page."}</p>
    </div>
  );
}

/** Overview: the code, totals and everyone in the organisation. */
export function TeamPage({ org, reload, openReport }) {
  const [{ list, error }, load] = useMembers();
  const [batch, setBatch] = useState(""), [find, setFind] = useState(""), [sort, setSort] = useState("name"), [msg, setMsg] = useState("");
  const w = words(org.kind), today = todayStr();
  const shown = useMemo(() => (list || []).filter((m) => (!batch || m.batch === batch) && m.name.toLowerCase().includes(find.toLowerCase()))
    .sort((a, b) => (sort === "most" ? b.week.totalSecs - a.week.totalSecs : sort === "least" ? a.week.totalSecs - b.week.totalSecs : a.name.localeCompare(b.name))), [list, batch, find, sort]);
  const act = async (job) => { setMsg(""); try { await job(); await load(); } catch (e) { setMsg(e.message); } };
  const csv = () => {
    const rows = [["Name", w.group, "Hours (7 days)", "Active days", "Sessions", "Tasks done", "Tasks open", "Distractions", "Last session"],
      ...shown.map((m) => [m.name, m.batch, hrs(m.week.totalSecs), m.week.activeDays, m.week.sessions, m.done, m.open, m.week.distractions, m.last])];
    downloadBlob(new Blob(["\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv" }), `${org.kind === "office" ? "team" : "students"}-${today}.csv`);
  };
  return (
    <div className="page suite-page">
      <div className="page-header"><h2 className="page-title">{org.name}</h2><p className="page-sub">The last 7 days of your {w.many}.</p></div>
      {list?.length === 0 && <Invite org={org} reload={reload} />}
      {error && <div className="auth-error" role="alert">{error} <button className="link" onClick={load}>Try again</button></div>}
      {msg && <div className="auth-error" role="alert">{msg}</div>}
      {!list && !error && <p className="suite-muted">Loading…</p>}
      {list?.length === 0 && <div className="suite-card empty"><h3>No {w.many} yet</h3><p>Send the invite link on your class or office group. Each person makes an account and agrees to share their weekly totals.</p></div>}
      {list?.length > 0 && (
        <>
          <div className="stat-row team-stats">
            <div><span>{list.length}</span><small>{list.length === 1 ? w.one : w.many}</small></div>
            <div><span>{list.filter((m) => m.last === today).length}</span><small>active today</small></div>
            <div><span>{hrs(list.reduce((a, m) => a + m.week.totalSecs, 0))}h</span><small>this week</small></div>
            <div><span>{list.filter(quiet).length}</span><small>quiet for 3 days</small></div>
          </div>
          <div className="team-tools">
            <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find by name" aria-label="Find by name" />
            <select value={batch} onChange={(e) => setBatch(e.target.value)} aria-label={w.group}><option value="">All {w.many}</option>{batchesOf(list).map((b) => <option key={b}>{b}</option>)}</select>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Order"><option value="name">A to Z</option><option value="most">Most time</option><option value="least">Least time</option></select>
            <button className="btn-o" onClick={csv}>Excel file</button>
          </div>
          <ul className="members">
            {shown.map((m) => (
              <li key={m.id}>
                <button className="m-main" onClick={() => openReport(m.id)}>
                  <b>{m.name}</b><small>{m.batch ? `${m.batch}, ` : ""}{m.last ? `last session ${m.last === today ? "today" : m.last}` : "no session yet"}</small>
                </button>
                <span className="m-hrs">{hrs(m.week.totalSecs)}h<small>{m.week.activeDays}/7 days</small></span>
                <details className="m-more"><summary aria-label={`Options for ${m.name}`}>⋯</summary><div>
                  <button onClick={() => { const b = window.prompt(`${w.group} for ${m.name}`, m.batch); if (b !== null) act(() => orgCall(`/members/${m.id}/batch`, { batch: b })); }}>Set {w.group.toLowerCase()}</button>
                  <button className="sec-danger" onClick={() => { if (window.confirm(`Remove ${m.name}? Their account and work stay theirs.`)) act(() => orgCall(`/members/${m.id}/remove`, {})); }}>Remove</button>
                </div></details>
              </li>
            ))}
          </ul>
          {!shown.length && <p className="suite-muted">Nobody matches.</p>}
          <h3 className="invite-h">Invite more</h3>
          <Invite org={org} reload={reload} />
        </>
      )}
    </div>
  );
}

/** One person's week, ready to send. Only the admin has this page. */
export function MemberReports({ org, picked, setPicked }) {
  const [{ list, error }, load] = useMembers();
  const [cfg, setCfg] = useState(() => loadList("org_report", { lang: "hi", phones: {} }));
  const [copied, setCopied] = useState(false);
  const save = (c) => { setCfg(c); saveList("org_report", c); };
  const w = words(org.kind), m = list?.find((x) => x.id === picked) || list?.[0];
  const text = m ? reportText(m.week, { name: m.name, lang: cfg.lang, mode: org.kind === "office" ? "office" : "student" }) + `\n${org.name}` : "";
  const digits = (cfg.phones[m?.id] || "").replace(/\D/g, ""), wa = digits.length === 10 ? "91" + digits : digits;
  return (
    <div className="page suite-page">
      <div className="page-header"><h2 className="page-title">Reports</h2><p className="page-sub">Pick a {w.one}, read the week and send it{org.kind === "office" ? "" : " to the parent"}.</p></div>
      {error && <div className="auth-error" role="alert">{error} <button className="link" onClick={load}>Try again</button></div>}
      {!list && !error && <p className="suite-muted">Loading…</p>}
      {list?.length === 0 && <div className="suite-card empty"><h3>Nothing to report yet</h3><p>Reports appear when your {w.many} join and finish a session.</p></div>}
      {m && (
        <div className="report-grid">
          <div className="suite-card">
            <div className="report-form"><label>{w.one === "student" ? "Student" : "Employee"}<select value={m.id} onChange={(e) => setPicked(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}{x.batch ? ` (${x.batch})` : ""}</option>)}</select></label></div>
            <div className="stat-row">
              <div><span>{hrs(m.week.totalSecs)}h</span><small>{w.time.toLowerCase()}</small></div><div><span>{m.week.activeDays}/7</span><small>active days</small></div>
              <div><span>{m.done}</span><small>tasks done</small></div><div><span>{m.week.distractions}</span><small>distractions</small></div>
            </div>
            <Bars week={m.week} />
            {m.week.subjRows.length > 0 && <ul className="suite-list">{m.week.subjRows.map((s) => <li key={s.name}>{s.name}: {hrs(s.secs)} h</li>)}</ul>}
          </div>
          <div className="suite-card">
            <div className="report-form">
              <label>{org.kind === "office" ? "WhatsApp number" : "Parent's WhatsApp number"}<input value={cfg.phones[m.id] || ""} onChange={(e) => save({ ...cfg, phones: { ...cfg.phones, [m.id]: e.target.value } })} placeholder="10 digits, kept only on this device" inputMode="tel" maxLength={15} /></label>
              <div className="seg" role="group" aria-label="Report language">{[["hi", "हिंदी"], ["en", "English"]].map(([id, l]) => <button key={id} className={cfg.lang === id ? "on" : ""} onClick={() => save({ ...cfg, lang: id })}>{l}</button>)}</div>
            </div>
            <div className="wa-preview" lang={cfg.lang}>{text}</div>
            <div className="res-actions">
              <a className="btn-p wa-btn" href={`https://wa.me/${wa}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
              <button className="btn-o" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} }}>{copied ? "Copied" : "Copy text"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function NoticesPage({ org, reload }) {
  const [{ list }] = useMembers();
  const [text, setText] = useState(""), [batch, setBatch] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const run = async (job) => { setBusy(true); setError(""); try { await job(); await reload(); } catch (e) { setError(e.message); } setBusy(false); };
  const w = words(org.kind);
  return (
    <div className="page suite-page">
      <div className="page-header"><h2 className="page-title">Notices</h2><p className="page-sub">Shown on the home screen of your {w.many}.</p></div>
      <form className="suite-card auth-form" onSubmit={(e) => { e.preventDefault(); run(async () => { await orgCall("/notices", { text, batch }); setText(""); }); }}>
        <label>Notice<textarea value={text} onChange={(e) => setText(e.target.value)} required maxLength={400} rows={3} placeholder={org.kind === "office" ? "Client files are due by Friday 5 pm." : "Test on chapter 4 this Saturday at 10 am."} /></label>
        <label>For<select value={batch} onChange={(e) => setBatch(e.target.value)}><option value="">Everyone</option>{batchesOf(list || []).map((b) => <option key={b}>{b}</option>)}</select></label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="btn-p auth-submit" disabled={busy}>Post notice</button>
      </form>
      <ul className="notice-list">{org.notices.map((n) => <li key={n.id}><div><p>{n.text}</p><small>{n.batch || "Everyone"}, {new Date(n.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</small></div><button className="btn-ghost" disabled={busy} onClick={() => run(() => orgCall(`/notices/${n.id}/remove`, {}))}>Delete</button></li>)}</ul>
      {!org.notices.length && <p className="suite-muted">No notices yet.</p>}
    </div>
  );
}
