import { createPortal } from "react-dom";
import { useState, useCallback, useEffect } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useTheme, THEMES } from "../../hooks/useTheme.js";
import { fmtTime } from "../../utils/helpers.js";
import Icon from "../common/Icon.jsx";
import { useMode, MODES } from "../../utils/mode.js";
import { getAuthUser, logOut, refreshMe } from "../../utils/auth.js";
import AuthModal from "../auth/AuthModal.jsx";
import SecurityModal from "../auth/SecurityModal.jsx";
import ReviewAdmin from "../auth/ReviewAdmin.jsx";

function AccountButton({ block, onAfter }) {
  const [user, setUser] = useState(getAuthUser);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [security, setSecurity] = useState(false);
  useEffect(() => { if (user) refreshMe().then(setUser); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!user) {
    return (
      <>
        <button className="nav-account" style={block ? { width:"100%", justifyContent:"center", marginTop:".4rem", borderRadius:8 } : undefined}
          onClick={() => { setOpen(true); }}>Log in</button>
        {open && createPortal(<AuthModal onClose={() => setOpen(false)} />, document.body)}
      </>
    );
  }
  const initial = (user.name || user.email || "?").trim().charAt(0).toUpperCase();
  return (
    <span style={{ position:"relative", display: block ? "block" : "inline-block", marginTop: block ? ".4rem" : 0 }}>
      <button className="nav-account" style={block ? { width:"100%", justifyContent:"center", borderRadius:8 } : undefined}
        onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}>
        <span className="av" aria-hidden="true">{initial}</span>{(user.name || "Account").split(" ")[0]}
      </button>
      {menu && (
        <div className={`account-menu${block ? " block" : ""}`} role="menu" ref={(el) => { if (block) el?.scrollIntoView({ block: "end" }); }}>
          <div className="who"><b>{user.name}</b>{user.email}</div>
          {user.isAdmin && <button className="btn-p" onClick={() => { setAdmin(true); setMenu(false); }}>Review requests</button>}
          <button className="btn-o" style={{ marginBottom: ".45rem" }} onClick={() => { setSecurity(true); setMenu(false); }}>Security and data</button>
          <button className="btn-o" onClick={() => logOut().then(() => window.location.reload(), () => window.alert("Could not log out. Check your internet and try again."))}>Log out</button>
        </div>
      )}
      {security && createPortal(<SecurityModal onClose={() => setSecurity(false)} />, document.body)}
      {admin && createPortal(<ReviewAdmin onClose={() => setAdmin(false)} />, document.body)}
    </span>
  );
}

const NAV_ALL = [
  { id:"home",     label:"Home",     icon:"home" },
  { id:"study",    label:"Timer",    icon:"timer" },
  { id:"engine",   label:"Study AI", icon:"engine" },
  { id:"revise",   label:"Revise",   icon:"revise" },
  { id:"meeting",  label:"Meetings", icon:"meeting", office:true },
  { id:"planner",  label:"Planner",  icon:"planner" },
  { id:"tracker",  label:"Tracker",  icon:"tracker" },
  { id:"report",   label:"Report",   icon:"report" },
  { id:"insights", label:"Insights", icon:"insights" },
  { id:"history",  label:"History",  icon:"history" },
  { id:"chat",     label:"AI Chat",  icon:"chat" },
];

function navFor(mode) {
  return NAV_ALL
    .filter((n) => !n.office || mode === "office")
    .map((n) => (n.id === "engine" ? { ...n, label: MODES[mode].engineName } : n));
}

function ModeSwitch({ mode, setMode, block }) {
  return (
    <div className={`mode-switch${block ? " block" : ""}`} role="group" aria-label="Mode">
      {["student", "office"].map((m) => (
        <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{m === "student" ? "Student" : "Office"}</button>
      ))}
    </div>
  );
}

export default function Navbar({ timerState, onOpenHelp }) {
  const { page, setPage } = useApp();
  const { theme, setTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mode, setMode] = useMode();
  const NAV = navFor(mode);
  const { tl, running } = timerState;

  const goTo = useCallback((id) => { setPage(id); setDrawerOpen(false); }, [setPage]);

  // The bottom bar sits outside <nav>: the blur on .nav would otherwise pin it to the top bar, over the menu button
  return (
    <>
    <nav className="nav">
      {/* Logo */}
      <div className="nav-logo" onClick={() => goTo("home")}>
        <div className="nav-logo-mark">A</div>
        ARK<span>MAESTER</span>
      </div>

      {/* Desktop links */}
      <div className="nav-links">
        {NAV.map((item) => (
          <button key={item.id} className={`nav-btn${page===item.id?" active":""}`} onClick={() => goTo(item.id)} title={item.label} aria-label={item.label}>
            <span className="nav-icon" aria-hidden="true"><Icon name={item.icon} /></span><span>{item.label}</span>
          </button>
        ))}
        <button className={`timer-pill${running?" running":""}`} onClick={() => goTo("study")} title="Timer">
          {running ? "▶ " : ""}{fmtTime(tl)}
        </button>
        <ModeSwitch mode={mode} setMode={(m) => { setMode(m); if (m === "student" && page === "meeting") setPage("engine"); }} />
        <button className="nav-help-btn" onClick={onOpenHelp} title="How Arkmaester Works" aria-label="How Arkmaester Works">?</button>
        <AccountButton />
        <select className="theme-select" value={theme} onChange={(e) => setTheme(e.target.value)} title="Theme">
          {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </div>

      {/* Hamburger */}
      <button className={`nav-hamburger${drawerOpen?" open":""}`} onClick={() => setDrawerOpen((o) => !o)} aria-label="Menu">
        <span /><span /><span />
      </button>

      {/* Mobile drawer */}
      <div className={`nav-drawer${drawerOpen?" open":""}`}>
        <ModeSwitch mode={mode} setMode={setMode} block />
        {NAV.map((item) => (
          <button key={item.id} className={`nav-btn${page===item.id?" active":""}`} onClick={() => goTo(item.id)}><span className="nav-icon" aria-hidden="true"><Icon name={item.icon} /></span><span>{item.label}</span></button>
        ))}
        <button className={`timer-pill${running?" running":""}`} onClick={() => goTo("study")}>{running ? "▶ " : ""}{fmtTime(tl)}</button>
        <button className="nav-help-btn" onClick={() => { onOpenHelp?.(); setDrawerOpen(false); }} style={{ width:"100%", borderRadius:8, marginTop:".4rem" }}>
          ? How It Works
        </button>
        <AccountButton block />
        <select className="theme-select" value={theme} onChange={(e) => setTheme(e.target.value)} style={{ marginTop:".4rem", width:"100%", padding:".4rem" }}>
          {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </div>
    </nav>
      <div className={`mobile-nav${drawerOpen ? " away" : ""}`} role="navigation" aria-label="Primary navigation">
        {NAV.filter((item) => ["home", "study", "engine", "planner", "report"].includes(item.id)).map((item) => (
          <button key={item.id} className={"mobile-nav-item" + (page===item.id ? " active" : "")} onClick={() => goTo(item.id)}>
            <span className="nav-icon" aria-hidden="true"><Icon name={item.icon} /></span><span>{item.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}



