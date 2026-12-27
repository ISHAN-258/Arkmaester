import { useCallback, useEffect, useMemo, useState } from "react";
import { GRADES, deckStats, forecast, newCard, nextLabel, parseImport, queue, review, mergeCards } from "../../utils/srs.js";
import Weak from "../common/Weak.jsx";
import { loadDeck, saveCards, saveLog } from "../../utils/deck.js";

// Revise: spaced-repetition flashcards. Cards come from Study AI (key terms and
// practice questions), from pasting a list, or typed by hand. Each answer moves
// the card further out (1 d, 3 d, a week...) or brings it back in 10 minutes.

const GRADE_TEXT = { again: "Forgot", hard: "Hard", good: "Got it", easy: "Easy" };

function Session({ cards, onAnswer, onExit }) {
  const [now] = useState(() => Date.now());
  const [ids] = useState(() => queue(cards, now).map((c) => c.id));
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [tally, setTally] = useState({ again: 0, hard: 0, good: 0, easy: 0 });
  const card = cards.find((c) => c.id === ids[i]);

  const answer = useCallback((g) => {
    if (!card || !shown) return;
    onAnswer(card, g);
    setTally((t) => ({ ...t, [g]: t[g] + 1 }));
    setShown(false);
    setI((n) => n + 1);
  }, [card, shown, onAnswer]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.("input, textarea")) return;
      if (e.code === "Space" || e.key === "Enter") { e.preventDefault(); if (!shown) setShown(true); else answer("good"); }
      else if (shown && ["1", "2", "3", "4"].includes(e.key)) answer(GRADES[Number(e.key) - 1]);
      else if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, answer, onExit]);

  if (!card) {
    const done = Object.values(tally).reduce((a, b) => a + b, 0);
    return (
      <div className="suite-card rv-done">
        <h3>Session finished</h3>
        <p>{done} card{done === 1 ? "" : "s"} reviewed: {tally.good + tally.easy} remembered, {tally.hard} hard, {tally.again} forgotten.</p>
        {tally.again > 0 && <p className="suite-muted">Forgotten cards come back in 10 minutes. Open Revise again then.</p>}
        <button className="btn-p" onClick={onExit}>Back to deck</button>
      </div>
    );
  }

  return (
    <div className="rv-session">
      <div className="rv-top">
        <span>{i + 1} of {ids.length}</span>
        <span className="rv-deck">{card.deck}</span>
        <button className="btn-ghost suite-mini" onClick={onExit}>End session</button>
      </div>
      <div className="rv-progress"><div style={{ width: `${(i / ids.length) * 100}%` }} /></div>
      <button className={`rv-card${shown ? " shown" : ""}`} onClick={() => setShown(true)} aria-live="polite">
        <div className="rv-front" translate="no">{card.front}</div>
        {shown ? <div className="rv-back" translate="no">{card.back}</div> : <div className="rv-hint">Think of the answer, then tap or press Space</div>}
      </button>
      {shown && (
        <div className="rv-grades">
          {GRADES.map((g, k) => (
            <button key={g} className={`rv-g ${g}`} onClick={() => answer(g)}>
              <b>{GRADE_TEXT[g]}</b><small>{nextLabel(card, g)} · {k + 1}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AddCards({ decks, onAdd }) {
  const [tab, setTab] = useState("one");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [deck, setDeck] = useState(decks[0] || "General");
  const [paste, setPaste] = useState("");
  const [msg, setMsg] = useState("");
  const preview = useMemo(() => (tab === "paste" ? parseImport(paste, deck) : []), [tab, paste, deck]);

  const submit = (e) => {
    e.preventDefault();
    const list = tab === "one" ? (front.trim() && back.trim() ? [newCard(front, back, { deck })] : []) : preview;
    if (!list.length) { setMsg(tab === "one" ? "Write both sides of the card." : "No cards found. Put one card per line: question - answer."); return; }
    const { added, skipped } = onAdd(list);
    setMsg(`${added} card${added === 1 ? "" : "s"} added${skipped ? `, ${skipped} already in the deck` : ""}.`);
    setFront(""); setBack(""); setPaste("");
  };

  return (
    <form className="suite-card rv-add" onSubmit={submit}>
      <div className="rv-add-head">
        <h3>Add cards</h3>
        <div className="seg" role="group" aria-label="How to add">
          <button type="button" className={tab === "one" ? "on" : ""} onClick={() => setTab("one")}>One card</button>
          <button type="button" className={tab === "paste" ? "on" : ""} onClick={() => setTab("paste")}>Paste a list</button>
        </div>
      </div>
      <label>Deck
        <input list="rv-decks" value={deck} onChange={(e) => setDeck(e.target.value)} maxLength={60} placeholder="e.g. Biology ch 3" />
        <datalist id="rv-decks">{decks.map((d) => <option key={d} value={d} />)}</datalist>
      </label>
      {tab === "one" ? (
        <>
          <label>Front (question)<textarea rows={2} value={front} onChange={(e) => setFront(e.target.value)} maxLength={500} placeholder="What is osmosis?" /></label>
          <label>Back (answer)<textarea rows={3} value={back} onChange={(e) => setBack(e.target.value)} maxLength={1200} placeholder="Movement of water through a membrane from low to high solute concentration." /></label>
        </>
      ) : (
        <label>One card per line: question - answer
          <textarea rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"Capital of Rajasthan - Jaipur\nNewton's 2nd law :: F = ma\nH2O - water"} />
          <span className="suite-muted">{preview.length} card{preview.length === 1 ? "" : "s"} found. Separators: " - ", " :: ", ": " or a tab.</span>
        </label>
      )}
      <div className="res-actions">
        <button className="btn-p" type="submit">{tab === "one" ? "Add card" : `Add ${preview.length || ""} cards`}</button>
        {msg && <span className="suite-muted" role="status">{msg}</span>}
      </div>
    </form>
  );
}

function CardList({ cards, onDelete, onReset }) {
  const [q, setQ] = useState("");
  const [deck, setDeck] = useState("all");
  const decks = useMemo(() => [...new Set(cards.map((c) => c.deck))].sort(), [cards]);
  const list = cards
    .filter((c) => deck === "all" || c.deck === deck)
    .filter((c) => !q || (c.front + " " + c.back).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.due - b.due);
  const when = (c) => {
    const d = c.due - Date.now();
    if (d <= 0) return "due now";
    if (d < 864e5) return `in ${Math.max(1, Math.round(d / 36e5))} h`;
    return `in ${Math.round(d / 864e5)} d`;
  };
  return (
    <div className="suite-card">
      <div className="rv-add-head">
        <h3>All cards</h3>
        <div className="rv-filters">
          <select value={deck} onChange={(e) => setDeck(e.target.value)} aria-label="Deck">
            <option value="all">All decks ({cards.length})</option>
            {decks.map((d) => <option key={d} value={d}>{d} ({cards.filter((c) => c.deck === d).length})</option>)}
          </select>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cards" aria-label="Search cards" />
        </div>
      </div>
      {list.length === 0 ? <p className="suite-muted">No cards match.</p> : (
        <ul className="rv-list">
          {list.slice(0, 200).map((c) => (
            <li key={c.id}>
              <div className="rv-li-text"><b translate="no">{c.front}</b><span translate="no">{c.back.split("\n")[0]}</span></div>
              <span className={`rv-when${c.due <= Date.now() ? " due" : ""}`}>{when(c)}</span>
              <button className="btn-ghost suite-mini" onClick={() => onReset(c.id)} title="Start this card over">Reset</button>
              <button className="btn-ghost suite-mini rv-del" onClick={() => onDelete(c.id)} aria-label={`Delete card ${c.front}`}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      {list.length > 200 && <p className="suite-muted">Showing the first 200. Search to narrow it down.</p>}
    </div>
  );
}

export default function RevisePage() {
  const [{ cards, log }, setDeck] = useState({ cards: null, log: [] });
  const [studying, setStudying] = useState(false);
  const [view, setView] = useState("deck");

  const reload = useCallback(() => loadDeck().then(setDeck), []);
  useEffect(() => {
    reload().then(() => loadDeck({ fresh: true })).then(setDeck);
    window.addEventListener("ark:cards", reload);
    return () => window.removeEventListener("ark:cards", reload);
  }, [reload]);

  // The deck in utils/deck.js is the one truth; it tells this page about every change
  const onAnswer = useCallback(async (card, grade) => {
    const t = Date.now(), d = await loadDeck();
    saveLog([...d.log, { t, grade }]);
    saveCards(d.cards.map((c) => (c.id === card.id ? review(c, grade, t) : c)));
  }, []);

  if (cards === null) return <div className="page suite-page"><p className="suite-muted">Loading your deck…</p></div>;

  const now = Date.now();
  const s = deckStats(cards, log, now);
  const todo = queue(cards, now).length;
  const f = forecast(cards, now, 7);
  const maxF = Math.max(1, ...f.map((d) => d.n));
  const decks = [...new Set(cards.map((c) => c.deck))].sort();

  if (studying) {
    return (
      <div className="page suite-page">
        <Session cards={cards} onAnswer={onAnswer} onExit={() => setStudying(false)} />
      </div>
    );
  }

  return (
    <div className="page suite-page revise-page">
      <div className="page-header">
        <h2 className="page-title">Revise</h2>
        <p className="page-sub">
          Flashcards that come back just before you would forget them. Make them from any Study AI result
          (key terms and practice questions), paste a list, or write your own.
        </p>
      </div>

      <div className="report-grid">
        <div className="suite-card rv-today">
          <div className="rv-big">
            <span>{todo}</span>
            <small>{todo === 1 ? "card to revise now" : "cards to revise now"}</small>
          </div>
          {todo > 0 ? (
            <button className="btn-p rv-start" onClick={() => setStudying(true)}>Start revising</button>
          ) : (
            <p className="suite-muted">{cards.length ? "All caught up. The next cards are in the forecast." : "Your deck is empty. Add cards below, or open Study AI and press “Add to Revise” on a result."}</p>
          )}
          <div className="stat-row">
            <div><span>{s.streak}</span><small>day streak</small></div>
            <div><span>{s.reviewedToday}</span><small>done today</small></div>
            <div><span>{s.retention == null ? "–" : s.retention + "%"}</span><small>remembered (30 d)</small></div>
            <div><span>{s.mature}/{s.total}</span><small>learned well</small></div>
          </div>
        </div>
        <div className="suite-card wide-block">
          <h3 className="rv-h">Next 7 days</h3>
          <div className="bars" aria-label="Cards due per day">
            {f.map((d) => (
              <div key={d.date} className="bar-col" title={`${d.label}: ${d.n} cards`}>
                <small>{d.n || ""}</small>
                <div className="bar" style={{ height: `${(d.n / maxF) * 100}%` }} />
                <small>{d.label}</small>
              </div>
            ))}
          </div>
          <p className="suite-muted">Keyboard: Space shows the answer, 1–4 grades it, Esc ends the session.</p>
        </div>
      </div>

      <Weak button={false} />
      <div className="suite-tabs" role="tablist" style={{ marginTop: "1.2rem" }}>
        {[["deck", "Add cards"], ["list", `All cards (${cards.length})`]].map(([id, l]) => (
          <button key={id} role="tab" aria-selected={view === id} className={view === id ? "on" : ""} onClick={() => setView(id)}>{l}</button>
        ))}
      </div>
      {view === "deck" && <AddCards decks={decks} onAdd={(list) => { const m = mergeCards(cards, list); saveCards(m.cards); return m; }} />}
      {view === "list" && (
        <CardList
          cards={cards}
          onDelete={(id) => saveCards(cards.filter((c) => c.id !== id))}
          onReset={(id) => saveCards(cards.map((c) => (c.id === id ? { ...c, due: Date.now(), interval: 0, reps: 0, ease: 2.5 } : c)))}
        />
      )}
    </div>
  );
}
