import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useMode } from "../../utils/mode.js";
import { isHandheld } from "../../utils/device.js";
import { getAuthUser, isOrgAdmin } from "../../utils/auth.js";
import { KEYS, storageGet, storageSet } from "../../utils/storage.js";

export const AFTER_MS = 5e3, QUIET_MS = 1200;   // so long after Home opens, but not in the middle of a tap or a scroll
const STEPS = {
  engine: { student: ["Want notes from a chapter?", "Click here. Give it a PDF or photos of the pages and you get notes, flashcards and questions."], office: ["Have a long document?", "Click here. You get a summary, the dates and what to do."] },
  planner: ["Want to plan your day?", "Click here and say it out loud. Your tasks are written down for you."],
  study: ["Want to start working?", "Click here. The timer runs 25 minutes, then you rest for 5."],
  revise: ["Exam coming up?", "Click here for flashcards. They come back just before you would forget them."],
  meeting: ["Just had a meeting?", "Click here. The recording or your notes become a list of tasks."],
  tracker: { phone: ["Phone keeps pulling you away?", "Click here, then lay it on the table. It notices when you pick it up."], laptop: ["Slouching or looking away?", "Click here. The camera tells you, and the video stays on this laptop."] },
  rank: ["Want to see your rank?", "Click here. You get points for time and answers. You decide if others can see you."],
};
const ORDER = { student: ["engine", "planner", "study", "revise", "tracker", "rank"], office: ["engine", "meeting", "planner", "study", "tracker", "rank"] };

/** The place on the screen to point at. The same page can have a button in the menu and one on Home: the one in the menu comes first. */
const find = (id) => [...document.querySelectorAll(`[data-guide="${id}"]`)].find((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest(".nav-drawer"); });

/**
 * Shown once, on Home, a few seconds after it opens for the first time: an arrow walks from button to button.
 * `ask` counts up when "How it works" asks for it again.
 */
export default function Guide({ ready, ask }) {
  const { page, setPage } = useApp(), [mode] = useMode();
  const [on, setOn] = useState(false), [i, setI] = useState(0), [spot, setSpot] = useState(null);
  const next = useRef(null), asked = useRef(ask);
  const ids = ORDER[mode].filter((id) => id !== "rank" || !isOrgAdmin()), id = ids[i];

  // Five seconds after Home opens. Touching or scrolling only holds it back for a moment: it must never start the wait again,
  // or people who look around, which is everyone, would not get to see it.
  useEffect(() => {
    if (!ready || on || page !== "home" || isOrgAdmin()) return;
    const start = Date.now(); let touched = 0, timer, over = false;
    const touch = () => { touched = Date.now(); }, evs = ["pointerdown", "keydown", "scroll"];
    storageGet(KEYS.GUIDED, null).then((seen) => {
      if (over || seen) return;
      evs.forEach((e) => window.addEventListener(e, touch, { capture: true, passive: true }));
      timer = setInterval(() => {
        const now = Date.now();
        if (now - start < AFTER_MS || now - touched < QUIET_MS || document.hidden || document.querySelector(".modal-bg")) return;
        if (document.activeElement?.matches("textarea, input:not([type=checkbox]):not([type=radio])")) return;     // writing something
        clearInterval(timer);
        void storageSet(KEYS.GUIDED, "1");                             // once means once, even if the page is closed in the middle
        setI(0); setOn(true);
      }, 300);
    });
    return () => { over = true; clearInterval(timer); evs.forEach((e) => window.removeEventListener(e, touch, { capture: true })); };
  }, [ready, on, page]);

  useEffect(() => { if (ask !== asked.current) { asked.current = ask; setPage("home"); setI(0); setOn(true); } }, [ask, setPage]);
  useEffect(() => { if (on && page !== "home") setOn(false); }, [on, page]);        // they clicked what the arrow points at

  useLayoutEffect(() => {
    if (!on || page !== "home") { setSpot(null); return; }
    const el = find(id);
    if (!el) { if (i < ids.length - 1) setI(i + 1); else setOn(false); return; }
    if (!el.closest(".nav, .mobile-nav")) el.scrollIntoView({ block: "center" });
    const put = () => { const r = el.getBoundingClientRect(); setSpot({ x: r.left, y: r.top, w: r.width, h: r.height }); };
    put(); next.current?.focus({ preventScroll: true });
    window.addEventListener("resize", put); window.addEventListener("scroll", put, true);
    return () => { window.removeEventListener("resize", put); window.removeEventListener("scroll", put, true); };
  }, [on, page, id, i, ids.length]);
  useEffect(() => {
    if (!on) return;
    const esc = (e) => { if (e.key === "Escape") setOn(false); };
    window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc);
  }, [on]);

  if (!on || !spot) return null;
  const text = Array.isArray(STEPS[id]) ? STEPS[id] : STEPS[id][mode] || STEPS[id][isHandheld() ? "phone" : "laptop"];
  const W = window.innerWidth, H = window.innerHeight, w = Math.min(320, W - 24), cx = spot.x + spot.w / 2, cy = spot.y + spot.h / 2;
  const side = spot.x + spot.w + w + 40 < W && spot.w < 300 && spot.x < 100 && W > 1024;      // the menu on the left: stand beside it
  const above = !side && cy > H / 2;
  const left = side ? spot.x + spot.w + 26 : Math.max(12, Math.min(W - w - 12, cx - w / 2));
  const box = side ? { left, top: Math.max(12, Math.min(H - 230, cy - 60)) } : above ? { left, bottom: H - spot.y + 26 } : { left, top: spot.y + spot.h + 26 };
  const arrow = side ? { left: spot.x + spot.w + 6, top: cy - 12, transform: "rotate(-90deg)" } : { left: cx - 12, top: above ? spot.y - 28 : spot.y + spot.h + 4, transform: above ? "rotate(180deg)" : "none" };
  const last = i === ids.length - 1;
  return (
    <div className="guide" role="dialog" aria-label="Where things are">
      <i className="guide-ring" style={{ left: spot.x - 4, top: spot.y - 4, width: spot.w + 8, height: spot.h + 8 }} />
      <svg className="guide-arrow" style={arrow} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 2 3 13h6v9h6v-9h6z" /></svg>
      <div className="guide-box" style={{ ...box, width: w }}>
        <div key={id} className="guide-text" aria-live="polite"><b>{text[0]}</b><p>{text[1]}</p></div>
        <div className="guide-acts"><small translate="no">{i + 1} / {ids.length}</small>{!last && <button className="link" onClick={() => setOn(false)}>Skip</button>}<button ref={next} className="btn-p" onClick={() => (last ? setOn(false) : setI(i + 1))}>{last ? "Got it" : "Next"}</button></div>
        {last && !getAuthUser() && <small>Log in first, so your work is saved.</small>}
      </div>
    </div>
  );
}
