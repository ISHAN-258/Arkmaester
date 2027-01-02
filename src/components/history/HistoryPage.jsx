import { useState, useMemo } from "react";
import { useApp } from "../../context/AppContext.jsx";
import PageTabs from "../common/PageTabs.jsx";
import FirstRound from "../common/FirstRound.jsx";
import Icon from "../common/Icon.jsx";
import { span } from "../../utils/report.js";
import { exportSessionCSV, exportSessionTxt } from "../../utils/export.js";

export default function HistoryPage() {
  const { sessionLog, subjects, clearSessionLog, setReportEntry } = useApp();
  const [filter, setFilter] = useState("all");
  const [sort,   setSort]   = useState("newest");
  const [search, setSearch] = useState("");
  const [page,   setPageNum] = useState(1);
  const PER_PAGE = 12;

  const filtered = useMemo(() => {
    let list = [...sessionLog];

    // Subject filter
    if (filter !== "all") {
      const id = +filter;
      list = list.filter((e) => e.subjId === id);
    }

    // Search in notes
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((e) => e.notes?.toLowerCase().includes(q));
    }

    // Sort
    if (sort === "newest")   list.sort((a, b) => b.ts - a.ts);
    if (sort === "oldest")   list.sort((a, b) => a.ts - b.ts);
    if (sort === "longest")  list.sort((a, b) => b.secs - a.secs);
    if (sort === "shortest") list.sort((a, b) => a.secs - b.secs);

    return list;
  }, [sessionLog, filter, sort, search]);

  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const paginated  = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const byDay = []; for (const e of paginated) { const d = new Date(e.ts).toDateString(); if (byDay.at(-1)?.[0] === d) byDay.at(-1)[1].push(e); else byDay.push([d, [e]]); }

  const totalHrs  = useMemo(() => sessionLog.reduce((a, e) => a + e.secs, 0) / 3600, [sessionLog]);
  const avgMins   = useMemo(() => sessionLog.length > 0 ? Math.round(sessionLog.reduce((a, e) => a + e.secs, 0) / sessionLog.length / 60) : 0, [sessionLog]);

  return (
    <div className="page">
      <PageTabs />

      {sessionLog.length > 0 && <p className="says"><b>{`${totalHrs.toFixed(1)}h`}</b> <span>{`in ${sessionLog.length} ${sessionLog.length === 1 ? "session" : "sessions"}, ${avgMins} min each on average.`}</span></p>}

      {sessionLog.length > 5 && <div className="hist-find">
        <input
          className="ti" style={{ flex: 1, minWidth: 150 }}
          placeholder="Search notes…"
          value={search} onChange={(e) => { setSearch(e.target.value); setPageNum(1); }}
        />
        <select className="ai" aria-label="Subject" value={filter} onChange={(e) => { setFilter(e.target.value); setPageNum(1); }}>
          <option value="all">All subjects</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className="ai" aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="longest">Longest first</option>
          <option value="shortest">Shortest first</option>
        </select>
      </div>}

      {!sessionLog.length ? <FirstRound>No finished rounds yet</FirstRound> : filtered.length === 0 ? <p className="log-empty">No sessions found.</p> : byDay.map(([day, list]) => (
        <section className="hist-day" key={day}>
          <h3>{new Date(list[0].ts).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}<small>{span(list.reduce((n, e) => n + e.secs, 0))}</small></h3>
          <ul className="lines">{list.map((e, i) => { const subj = subjects.find((s) => s.id === e.subjId); return (
            <li key={e.id ?? i}>
              <time>{new Date(e.ts).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</time>
              <button onClick={() => setReportEntry(e)}><b style={{ "--c": subj?.color || "var(--muted2)" }} translate={subj ? "no" : undefined}>{subj?.name ?? "No subject"}</b>{e.notes && <span translate="no">{e.notes}</span>}</button>
              <strong>{span(e.secs)}</strong>
              <button className="link" aria-label="Save as a text file" title="Save as a text file" onClick={() => exportSessionTxt(e, subjects)}><Icon name="save" size={17} /></button>
            </li>); })}</ul>
        </section>))}

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: "flex", gap: ".35rem", justifyContent: "center", marginTop: "1rem", flexWrap: "wrap" }}>
          {Array.from({ length: totalPages }, (_, i) => (
            <button
              key={i}
              className={`mb${page === i + 1 ? " active" : ""}`}
              onClick={() => setPageNum(i + 1)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}
      {sessionLog.length > 0 && <div className="hist-end">
        <button className="link" onClick={() => exportSessionCSV(sessionLog, subjects)}>Download all as CSV</button>
        <button className="link bad" onClick={() => { if (confirm("Clear ALL session history?")) clearSessionLog(); }}>Delete the history</button>
      </div>}
    </div>
  );
}
