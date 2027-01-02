import { useApp } from "../../context/AppContext.jsx";
/** Chapters with many wrong answers. The wrong questions are already in Flashcards. */
export default function Weak({ button = true }) {
  const { weak, setPage } = useApp(); if (!weak.length) return null;
  return (
    <div className="suite-card weak"><h3>Weak chapters</h3>
      <ul>{weak.slice(0, 5).map((w) => <li key={w.ch}><span translate="no">{w.ch}</span><b>{w.pct}% right</b></li>)}</ul>
      <p className="suite-muted">The questions you got wrong are waiting in Flashcards.</p>
      {button && <button className="btn-p" onClick={() => setPage("revise")}>Practise them</button>}
    </div>
  );
}
