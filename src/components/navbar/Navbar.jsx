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
import { parentOf } from "../../utils/nav.js";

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
  { id:"report",   label:"Progress", icon:"insights", admin:false },
];
/** Five places, for an organisation's admin their own first. */
const navFor = (mode, admin) => NAV_ALL.filter((n) => n.admin === undefined || n.admin === admin).map((n) => (n.id === "engine" ? { ...n, label: MODES[mode].engineName } : n));

/** What is set once and then left alone. */
function Settings({ onOpenHelp }) {
  const { theme, setTheme } = useTheme();
  return (
    <details className="nav-set"><summary>Settings</summary>
      <div><label>Colours <select className="theme-select" value={theme} onChange={(e) => setTheme(e.target.value)}>{THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label><LangSwitch /><button className="link" onClick={onOpenHelp}>How it works</button></div>
    </details>
  );
}

export default function Navbar({ timerState, onOpenHelp, org, onOrgChange }) {
  const { page, setPage } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mode] = useMode(), admin = isOrgAdmin(), NAV = navFor(mode, admin), here = parentOf(page);
  const { tl, running, total } = timerState, going = running || tl < total;
  const goTo = useCallback((id) => { setPage(id); setDrawerOpen(false); }, [setPage]);
  const clock = going && !admin && <button className={`timer-pill${running ? " running" : ""}`} onClick={() => goTo("study")} title="Timer">{fmtTime(tl)}</button>;

  // The bottom bar sits outside <nav>: the blur on .nav would otherwise pin it to the top bar, over the menu button
  return (
    <>
    <nav className="nav">
      <div className="nav-logo" onClick={() => goTo(NAV[0].id)}><Mark size={30} /><b>ARKMaester</b></div>

      <div className="nav-links">
        <div className="nav-main">{NAV.map((item) => <button key={item.id} data-guide={item.id} className={`nav-btn${here === item.id ? " active" : ""}`} aria-current={here === item.id ? "page" : undefined} onClick={() => goTo(item.id)}><span>{item.label}</span></button>)}</div>
        {clock}
        <div className="nav-more">
          <button className={`nav-ask${page === "chat" ? " on" : ""}`} onClick={() => goTo("chat")}>Ask</button>
          <AccountButton org={org} onOrgChange={onOrgChange} />
          <Settings onOpenHelp={onOpenHelp} />
        </div>
      </div>

      <div className="nav-top">{clock}<button className={`nav-ask${page === "chat" ? " on" : ""}`} onClick={() => goTo("chat")}>Ask</button></div>
      <button className={`nav-hamburger${drawerOpen?" open":""}`} onClick={() => setDrawerOpen((o) => !o)} aria-label="Menu" aria-expanded={drawerOpen}><span /><span /><span /></button>

      <div className={`nav-drawer${drawerOpen?" open":""}`}>
        <AccountButton block org={org} onOrgChange={onOrgChange} />
        <Settings onOpenHelp={() => { onOpenHelp?.(); setDrawerOpen(false); }} />
      </div>
    </nav>
      <div className={`mobile-nav${drawerOpen ? " away" : ""}`} role="navigation" aria-label="Primary navigation" style={{ gridTemplateColumns: `repeat(${NAV.length}, 1fr)` }}>
        {NAV.map((item) => (
          <button key={item.id} data-guide={item.id} className={"mobile-nav-item" + (here === item.id ? " active" : "")} aria-current={here === item.id ? "page" : undefined} onClick={() => goTo(item.id)}>
            <span className="nav-icon" aria-hidden="true"><Icon name={item.icon} /></span><span>{item.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}
