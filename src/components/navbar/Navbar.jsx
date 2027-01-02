import { logoSoundOn, setLogoSound } from "../../utils/logoSound.js";
import { createPortal } from "react-dom";
import { useState, useCallback, useEffect } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useTheme, THEMES } from "../../hooks/useTheme.js";
import { fmtTime } from "../../utils/helpers.js";
import Mark from "../common/Mark.jsx";
import Icon from "../common/Icon.jsx";
import { useMode, MODES } from "../../utils/mode.js";
import { getAuthUser, isOrgAdmin, logOut, refreshMe } from "../../utils/auth.js";
import Reminders from "../common/Reminders.jsx";
import PhotoModal from "../auth/PhotoModal.jsx";
import Avatar from "../common/Avatar.jsx";
import LangSwitch from "../common/LangSwitch.jsx";
import AuthModal from "../auth/AuthModal.jsx";
import SecurityModal from "../auth/SecurityModal.jsx";
import OrgModal from "../org/OrgModal.jsx";
import ReviewAdmin from "../auth/ReviewAdmin.jsx";

function AccountButton({ block, org, onOrgChange }) {
  const [user, setUser] = useState(getAuthUser);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [security, setSecurity] = useState(false);
  const [orgOpen, setOrgOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [sound, setSound] = useState(logoSoundOn);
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
  return (
    <span style={{ position:"relative", display: block ? "block" : "inline-block", marginTop: block ? ".4rem" : 0 }}>
      {user.isAdmin && <button className="nav-account nav-admin" style={block ? { width:"100%", justifyContent:"center", borderRadius:8 } : undefined} onClick={() => { setAdmin(true); setMenu(false); }}>Admin panel</button>}
      <button className="nav-account" style={block ? { width:"100%", justifyContent:"center", borderRadius:8 } : undefined}
        onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}>
        <Avatar name={user.name || user.email} photo={user.photo} /><span translate="no">{(user.name || "Account").split(" ")[0]}</span>
      </button>
      {menu && (
        <div className={`account-menu${block ? " block" : ""}`} role="menu" ref={(el) => { if (block) el?.scrollIntoView({ block: "end" }); }}>
          <div className="who"><b>{user.name}</b>{user.email}</div>
          <button className="btn-o" style={{ marginBottom: ".45rem" }} onClick={() => { setPhotoOpen(true); setMenu(false); }}>{user.photo ? "Change photo" : "Add a photo"}</button>
          {!org?.admin && <button className="btn-o" style={{ marginBottom: ".45rem" }} onClick={() => { setOrgOpen(true); setMenu(false); }}>{org ? org.name : "Join an organisation"}</button>}
          <button className="btn-o" style={{ marginBottom: ".45rem" }} onClick={() => { setSecurity(true); setMenu(false); }}>Security and data</button>
          {!org?.admin && <div style={{ marginBottom: ".45rem" }}><Reminders /></div>}
          <button className="btn-o" style={{ marginBottom: ".45rem" }} role="menuitemcheckbox" aria-checked={sound} onClick={() => { setLogoSound(!sound); setSound(!sound); }}>Opening sound: {sound ? "on" : "off"}</button>
          <button className="btn-o" onClick={() => logOut().then(() => window.location.reload(), () => window.alert("Could not log out. Check your internet and try again."))}>Log out</button>
        </div>
      )}
      {orgOpen && createPortal(<OrgModal org={org} onChange={onOrgChange} onClose={() => setOrgOpen(false)} />, document.body)}
      {photoOpen && createPortal(<PhotoModal user={user} onChange={setUser} onClose={() => setPhotoOpen(false)} />, document.body)}
      {security && createPortal(<SecurityModal onClose={() => setSecurity(false)} />, document.body)}
      {admin && createPortal(<ReviewAdmin onClose={() => setAdmin(false)} />, document.body)}
    </span>
  );
}

const NAV_ALL = [
  { id:"home",     label:"Home",     icon:"home", admin:false },
  { id:"team",     label:"People",   icon:"meeting", admin:true },
  { id:"reports",  label:"Reports",  icon:"report", admin:true },
  { id:"notices",  label:"Notices",  icon:"notice", admin:true },
  { id:"study",    label:"Timer",    icon:"timer" },
  { id:"engine",   label:"Study AI", icon:"engine" },
  { id:"planner",  label:"Planner",  icon:"planner" },
  { id:"tracker",  label:"Tracker",  icon:"tracker" },
  { id:"report",   label:"Report",   icon:"report", admin:false },
  { id:"meeting",  label:"Meetings", icon:"mic", mode:"office" },
  { id:"revise",   label:"Revise",   icon:"revise", mode:"student" },
  { id:"rank",     label:"Rank",     icon:"rank", admin:false },
  { id:"insights", label:"Insights", icon:"insights", admin:false },
  { id:"history",  label:"History",  icon:"history", admin:false },
  { id:"chat",     label:"Ask",  icon:"chat" },
];
const BOTTOM = { true: ["team", "reports", "notices", "engine", "planner", "chat"], false: ["home", "study", "engine", "planner", "revise", "meeting", "report"] };

// What belongs together stands together: today's work, learning, looking back.
const GROUPS = [["home", "team", "reports", "notices", "study", "planner"], ["engine", "meeting", "revise", "chat"], ["tracker", "report", "insights", "history", "rank"]];
/** Everyone sees only their own version: student or office, member or admin. */
const navFor = (mode, admin) => NAV_ALL
  .filter((n) => (n.admin === undefined || n.admin === admin) && (!n.mode || n.mode === mode))
  .map((n) => (n.id === "engine" ? { ...n, label: MODES[mode].engineName } : n));

export default function Navbar({ timerState, onOpenHelp, org, onOrgChange }) {
  const { page, setPage } = useApp();
  const { theme, setTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mode] = useMode(), admin = isOrgAdmin();
  const NAV = navFor(mode, admin);
  const groups = GROUPS.map((ids) => ids.map((id) => NAV.find((n) => n.id === id)).filter(Boolean)).filter((g) => g.length);
  const { tl, running } = timerState;

  const goTo = useCallback((id) => { setPage(id); setDrawerOpen(false); }, [setPage]);

  // The bottom bar sits outside <nav>: the blur on .nav would otherwise pin it to the top bar, over the menu button
  return (
    <>
    <nav className="nav">
      {/* Logo */}
      <div className="nav-logo" onClick={() => goTo(NAV[0].id)}>
        <Mark size={30} />
        <b>ARKMaester</b>
      </div>

      {/* Desktop links */}
      <div className="nav-links">
        {groups.map((g) => <div className="nav-group" key={g[0].id}>{g.map((item) => (
          <button key={item.id} data-guide={item.id} className={`nav-btn${page===item.id?" active":""}`} aria-current={page === item.id ? "page" : undefined} onClick={() => goTo(item.id)}><span>{item.label}</span></button>
        ))}</div>)}
        <button className={`timer-pill${running?" running":""}`} onClick={() => goTo("study")} title="Timer">
          {fmtTime(tl)}
        </button>
        <button className="nav-help-btn" onClick={onOpenHelp} title="How Arkmaester Works" aria-label="How Arkmaester Works">?</button>
        <AccountButton org={org} onOrgChange={onOrgChange} />
        <select aria-label="Theme" className="theme-select" value={theme} onChange={(e) => setTheme(e.target.value)} title="Theme">
          {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <LangSwitch />
      </div>

      {/* Hamburger */}
      <button className={`nav-hamburger${drawerOpen?" open":""}`} onClick={() => setDrawerOpen((o) => !o)} aria-label="Menu">
        <span /><span /><span />
      </button>

      {/* Mobile drawer */}
      <div className={`nav-drawer${drawerOpen?" open":""}`}>
        {groups.map((g) => <div className="nav-group" key={g[0].id}>{g.map((item) => (
          <button key={item.id} className={`nav-btn${page===item.id?" active":""}`} aria-current={page === item.id ? "page" : undefined} onClick={() => goTo(item.id)}><span>{item.label}</span></button>
        ))}</div>)}
        <button className={`timer-pill${running?" running":""}`} onClick={() => goTo("study")}>{fmtTime(tl)}</button>
        <button className="nav-help-btn" onClick={() => { onOpenHelp?.(); setDrawerOpen(false); }} style={{ width:"100%", borderRadius:8, marginTop:".4rem" }}>
          ? How It Works
        </button>
        <AccountButton block org={org} onOrgChange={onOrgChange} />
        <select aria-label="Theme" className="theme-select" value={theme} onChange={(e) => setTheme(e.target.value)} style={{ marginTop:".4rem", width:"100%", padding:".4rem" }}>
          {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <LangSwitch />
      </div>
    </nav>
      <div className={`mobile-nav${drawerOpen ? " away" : ""}`} role="navigation" aria-label="Primary navigation">
        {NAV.filter((item) => BOTTOM[admin].includes(item.id)).map((item) => (
          <button key={item.id} data-guide={item.id} className={"mobile-nav-item" + (page===item.id ? " active" : "")} onClick={() => goTo(item.id)}>
            <span className="nav-icon" aria-hidden="true"><Icon name={item.icon} /></span><span>{item.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}



