import { memo, startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "../../context/AppContext.jsx";
import MindMap from "./MindMap.jsx";
import Quiz from "./Quiz.jsx";
import { cardsFromResult } from "../../utils/srs.js";
import { addCards, loadDeck } from "../../utils/deck.js";
import { callEngine } from "../../utils/upload.js";
import { getSource, notesAsText } from "../../utils/source.js";

function Weak({ pages }) {
  if (!pages?.length) return null;
  return (
    <div className="nb weak">
      Some pages were unclear, so they were not guessed:{" "}
      {pages.map((p, i) => <span key={i}><b>page {p.page}</b>{p.reason ? ` (${p.reason})` : ""}{i < pages.length - 1 ? ", " : ""}</span>)}.
      Re-upload a clearer photo of {pages.length > 1 ? "those pages" : "that page"}.
    </div>
  );
}

function Tabs({ tabs, active, onChange }) {
  return (
    <div className="suite-tabs" role="tablist">
      {tabs.map(([id, label]) => (
        <button key={id} role="tab" aria-selected={active === id} className={active === id ? "on" : ""} onClick={() => onChange(id)}>{label}</button>
      ))}
    </div>
  );
}

function TaskList({ items, render, addLabel = "Add all to Planner" }) {
  const { addTask } = useApp();
  const [added, setAdded] = useState(false);
  if (!items?.length) return <p className="suite-muted">Nothing found.</p>;
  return (
    <>
      <ul className="suite-list tasks">{items.map((t, i) => <li key={i}>{render(t)}</li>)}</ul>
      <button className="btn-o suite-mini" disabled={added} onClick={() => {
        items.forEach((t) => addTask(t.task + (t.owner ? ` — ${t.owner}` : "") + (t.deadline ? ` (by ${t.deadline})` : ""), { priority: t.priority || "medium" }));
        setAdded(true);
      }}>{added ? "✓ Added to Planner" : addLabel}</button>
    </>
  );
}

/** Detailed notes, topic by topic. Results saved by older versions are a plain list. */
function Notes({ r }) {
  if (!Array.isArray(r.sections)) return <ul className="suite-list">{(r.notes || []).map((n, i) => <li key={i}>{n}</li>)}</ul>;
  const go = (i) => document.getElementById(`note-${i}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div className="notes">
      {r.missing && <div className="nb weak">One part of this chapter could not be read by the AI. Make the material again to get it.</div>}
      {r.sections.length > 2 && <nav className="notes-toc" aria-label="Topics">{r.sections.map((s, i) => <button key={i} onClick={() => go(i)}>{s.h}</button>)}</nav>}
      {r.sections.map((s, i) => (
        <section key={i} id={`note-${i}`}>
          <h4>{s.h}</h4>
          {s.about && <p>{s.about}</p>}
          <dl>{s.points.map((p, j) => <div key={j}><dt>{p.k}</dt><dd>{p.t}{p.sub?.length > 0 && <ul>{p.sub.map((x, n) => <li key={n}>{x}</li>)}</ul>}</dd></div>)}</dl>
          {s.formulas?.length > 0 && <div className="notes-box"><b>Formulas</b>{s.formulas.map((f, n) => <p key={n}>{f}</p>)}</div>}
          {s.example && <div className="notes-box"><b>Example</b><p>{s.example}</p></div>}
        </section>
      ))}
    </div>
  );
}

const Page = memo(Notes), Map = memo(MindMap), Practice = memo(Quiz);

export function StudentResult({ r, id, lang, onChange }) {
  const [tab, setTab] = useState("notes");
  const { addTask } = useApp();
  const [rev, setRev] = useState(false);
  const [picked, setPicked] = useState({});                 // lives here, so looking at the notes does not wipe the answers
  const [cards, setCards] = useState({ done: 0, msg: "" });
  const [more, setMore] = useState({ busy: false, err: "", none: false });
  const made = useMemo(() => cardsFromResult(r), [r]);
  useEffect(() => { loadDeck().catch(() => {}); }, []);     // ready before the button is pressed

  const addAll = async () => {
    setCards((c) => ({ ...c, msg: "Adding…" }));
    const { added } = await addCards(made);
    setCards({ done: made.length, msg: added ? `✓ ${added} cards in Flashcards` : "✓ Already in Flashcards" });
  };
  const askMore = useCallback(async () => {
    setMore({ busy: true, err: "", none: false });
    try {
      const old = r.questions || [], src = (await getSource(id)) || { files: [], text: notesAsText(r) };
      const out = await callEngine({ kind: "material", mode: "student", want: "questions", lang, ...src, asked: old.map((q) => q.q) });
      const fresh = out.result?.questions || [];
      if (fresh.length) { onChange(id, { questions: [...old, ...fresh] }); setCards((c) => ({ ...c, msg: "" })); }
      setMore({ busy: false, err: "", none: !fresh.length });
    } catch (e) { setMore({ busy: false, err: e.message || "The server did not answer. Wait a minute and try again.", none: false }); }
  }, [r, id, lang, onChange]);

  const left = made.length - cards.done;
  return (
    <>
      <Weak pages={r.weak_pages} />
      <Tabs active={tab} onChange={setTab} tabs={[["notes", "Notes"], ["map", "Mind map"], ["terms", "Key terms"], ["quiz", `Practice (${r.questions?.length || 0})`]]} />
      {tab === "notes" && <Page r={r} />}
      {tab === "map" && <Map data={r} />}
      {tab === "terms" && (
        <dl className="terms">{(r.key_terms || []).map((t, i) => <div key={i}><dt>{t.term}</dt><dd>{t.meaning}</dd></div>)}</dl>
      )}
      {tab === "quiz" && <Practice chapter={r.title} questions={r.questions} picked={picked} setPicked={setPicked} more={more} onMore={askMore} />}
      <div className="res-actions">
        <button className="btn-o suite-mini" disabled={rev} onClick={() => { setRev(true); startTransition(() => addTask(`Revise: ${r.title}`, { priority: "medium" })); }}>
          {rev ? "✓ Revision added" : "Add revision to Planner"}
        </button>
        {made.length > 0 && (
          <button className="btn-p suite-mini" disabled={!!cards.msg} onClick={addAll}>
            {cards.msg || `Add ${left} ${cards.done ? "new " : ""}flashcards to the deck`}
          </button>
        )}
        <button className="btn-ghost suite-mini" onClick={() => window.print()}>Print / Save PDF</button>
      </div>
    </>
  );
}

export function OfficeResult({ r }) {
  const [tab, setTab] = useState("summary");
  return (
    <>
      <Weak pages={r.weak_pages} />
      <Tabs active={tab} onChange={setTab} tabs={[["summary", "Summary"], ["points", "Key points"], ["actions", `Actions (${r.action_items?.length || 0})`], ["risks", "Dates & risks"]]} />
      {tab === "summary" && <p className="res-summary">{r.summary}</p>}
      {tab === "points" && <ul className="suite-list">{(r.key_points || []).map((n, i) => <li key={i}>{n}</li>)}</ul>}
      {tab === "actions" && <TaskList items={r.action_items} render={(t) => <><b>{t.task}</b>{t.owner && <span className="tag">{t.owner}</span>}{t.deadline && <span className="tag due">{t.deadline}</span>}</>} />}
      {tab === "risks" && (
        <>
          {r.important_dates?.length > 0 && <><h4 className="res-h">Important dates</h4><ul className="suite-list">{r.important_dates.map((d, i) => <li key={i}><b>{d.date}</b> — {d.what}</li>)}</ul></>}
          <h4 className="res-h">Check carefully</h4>
          {r.risks?.length ? <ul className="suite-list risk">{r.risks.map((d, i) => <li key={i}>{d}</li>)}</ul> : <p className="suite-muted">No red flags found.</p>}
        </>
      )}
      <div className="res-actions"><button className="btn-ghost suite-mini" onClick={() => window.print()}>Print / Save PDF</button></div>
    </>
  );
}

export function MeetingResult({ r }) {
  return (
    <>
      <p className="res-summary">{r.summary}</p>
      <h4 className="res-h">Tasks</h4>
      <TaskList items={r.tasks} render={(t) => <><span className={`pri ${t.priority || "medium"}`} /> <b>{t.task}</b>{t.owner && <span className="tag">{t.owner}</span>}{t.deadline && <span className="tag due">{t.deadline}</span>}</>} />
      {r.decisions?.length > 0 && <><h4 className="res-h">Decisions</h4><ul className="suite-list">{r.decisions.map((d, i) => <li key={i}>{d}</li>)}</ul></>}
      {r.open_questions?.length > 0 && <><h4 className="res-h">Still unclear</h4><ul className="suite-list">{r.open_questions.map((d, i) => <li key={i}>{d}</li>)}</ul></>}
      <div className="res-actions"><button className="btn-ghost suite-mini" onClick={() => {
        const lines = [`*${r.title}*`, r.summary, "", "*Tasks*", ...(r.tasks || []).map((t, i) => `${i + 1}. ${t.task}${t.owner ? " — " + t.owner : ""}${t.deadline ? " (by " + t.deadline + ")" : ""}`)];
        window.open("https://wa.me/?text=" + encodeURIComponent(lines.join("\n")), "_blank", "noopener");
      }}>Share on WhatsApp</button></div>
    </>
  );
}
