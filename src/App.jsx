import { useEffect, useState } from "react";
import { AppProvider, useApp } from "./context/AppContext.jsx";
import { useTimer } from "./hooks/useTimer.js";
import { useNotifications } from "./hooks/useNotifications.js";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts.js";
import { storageGet, storageSet, KEYS } from "./utils/storage.js";

import ErrorBoundary  from "./components/common/ErrorBoundary.jsx";
import Welcome        from "./components/auth/Welcome.jsx";
import { getAuthUser, isOrgAdmin, needsWelcome, pendingJoin } from "./utils/auth.js";
import Onboarding     from "./components/onboarding/Onboarding.jsx";
import HowItWorksModal from "./components/onboarding/HowItWorksModal.jsx";
import Navbar         from "./components/navbar/Navbar.jsx";
import HomePage       from "./components/home/HomePage.jsx";
import Notices        from "./components/common/Notices.jsx";
import OrgModal       from "./components/org/OrgModal.jsx";
import ResetPassword  from "./components/auth/ResetPassword.jsx";
import { MemberReports, NoticesPage, TeamPage } from "./components/org/AdminPages.jsx";
import { useOrg }     from "./utils/org.js";
import TimerPage      from "./components/timer/TimerPage.jsx";
import TrackerPage    from "./components/tracker/TrackerPage.jsx";
import PlannerPage    from "./components/planner/PlannerPage.jsx";
import InsightsPage   from "./components/analytics/InsightsPage.jsx";
import HistoryPage    from "./components/history/HistoryPage.jsx";
import AIChatPage     from "./components/chatbot/AIChat.jsx";
import EnginePage     from "./components/engine/EnginePage.jsx";
import ReportPage     from "./components/report/ReportPage.jsx";
import RevisePage     from "./components/revise/RevisePage.jsx";
import { useMode }    from "./utils/mode.js";
import { SessionToast, ReportModal, NotesModal } from "./components/modals/SessionModals.jsx";

function LoadingScreen() {
  return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"center", height:"100vh", flexDirection:"column", gap:"1.25rem", background:"var(--bg)" }}>
      <div style={{ width:52, height:52, borderRadius:13, background:"var(--grad-brand)", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:900, fontSize:"1.3rem", color:"#000", boxShadow:"0 6px 28px rgba(var(--accent-rgb),.35)", animation:"float 3s ease-in-out infinite" }}>A</div>
      <div style={{ fontFamily:"var(--mono)", color:"var(--cyan)", fontSize:".65rem", letterSpacing:"4px" }}>ARKMAESTER</div>
      <div style={{ display:"flex", gap:".3rem" }}>
        {[0,1,2].map((i) => (
          <div key={i} style={{ width:6, height:6, borderRadius:"50%", background:"var(--cyan)", animation:`pulse 1.2s ${i*.2}s infinite` }} />
        ))}
      </div>
    </div>
  );
}

function InnerApp() {
  const { page, setPage, pomoMins, activeSubjId, handleSessionComplete, tasks, loaded } = useApp();
  const { askPermission, startSchedulers } = useNotifications();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const [mode] = useMode();
  const [org, reloadOrg] = useOrg();
  const [picked, setPicked] = useState("");
  const [joining, setJoining] = useState(() => (getAuthUser() && !isOrgAdmin() ? pendingJoin.get() : ""));
  const timerState = useTimer({ pomoMins, activeSubjId, onSessionComplete: handleSessionComplete });

  useKeyboardShortcuts({ timerState, setPage });

  // Check onboarding
  useEffect(() => {
    if (!loaded || isOrgAdmin()) return;
    storageGet(KEYS.ONBOARDED, null).then((seen) => {
      if (!seen) setShowOnboarding(true);
    });
  }, [loaded]);

  // Request notification permission
  useEffect(() => {
    if (!loaded) return;
    askPermission().then(() => startSchedulers(tasks));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  if (!loaded) return <LoadingScreen />;

  return (
    <>
      <div className="grid-bg" />
      <canvas id="confetti-canvas" style={{ position:"fixed", inset:0, pointerEvents:"none", zIndex:999 }} />

      {!showOnboarding && joining && org === null && <OrgModal org={null} startCode={joining} onChange={reloadOrg} onClose={() => setJoining("")} />}
      {showOnboarding && (
        <Onboarding onComplete={() => {
          void storageSet(KEYS.ONBOARDED, "1");
          setShowOnboarding(false);
        }} />
      )}

      {showHelp && <HowItWorksModal onClose={() => setShowHelp(false)} />}

      <Navbar timerState={timerState} onOpenHelp={() => setShowHelp(true)} org={org} onOrgChange={reloadOrg} />
      <Notices />

      <main>
        {page === "home"     && <HomePage org={org} onOpenHelp={() => setShowHelp(true)} />}
        {org?.admin && page === "team"    && <TeamPage org={org} reload={reloadOrg} openReport={(id) => { setPicked(id); setPage("reports"); }} />}
        {org?.admin && page === "reports" && <MemberReports org={org} picked={picked} setPicked={setPicked} />}
        {org?.admin && page === "notices" && <NoticesPage org={org} reload={reloadOrg} />}
        {org === null && ["team", "reports", "notices"].includes(page) && <div className="page"><div className="suite-card empty"><h3>Your organisation could not be loaded</h3><p>Check your internet and try again.</p><button className="btn-p" onClick={reloadOrg}>Try again</button></div></div>}
        {page === "study"    && <TimerPage timerState={timerState} />}
        {page === "tracker"  && <TrackerPage />}
        {page === "planner"  && <PlannerPage />}
        {page === "insights" && <InsightsPage />}
        {page === "history"  && <HistoryPage />}
        {page === "chat"     && <AIChatPage />}
        {page === "engine"   && <EnginePage kind="material" />}
        {page === "meeting"  && (mode === "office" ? <EnginePage kind="meeting" /> : <EnginePage kind="material" />)}
        {page === "report"   && <ReportPage org={org} />}
        {page === "revise"   && <RevisePage />}
      </main>

      <SessionToast />
      <ReportModal />
      <NotesModal />
    </>
  );
}

// Links from outside: an invite (?join=CODE) and a password reset (#reset=…). Neither stays in the address bar.
const url = new URL(window.location.href);
const resetToken = url.hash.startsWith("#reset=") ? url.hash.slice(7) : "";
const invite = (url.searchParams.get("join") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
if (invite.length === 8) pendingJoin.set(invite);
if (resetToken || url.searchParams.has("join")) window.history.replaceState(null, "", url.pathname);

export default function App() {
  const [reset, setReset] = useState(resetToken);
  const [welcome, setWelcome] = useState(needsWelcome);
  if (reset) return <ErrorBoundary><ResetPassword token={reset} onDone={() => setReset("")} /></ErrorBoundary>;
  if (welcome) return <ErrorBoundary><Welcome onSkip={() => setWelcome(false)} /></ErrorBoundary>;
  return (
    <ErrorBoundary>
      <AppProvider>
        <InnerApp />
      </AppProvider>
    </ErrorBoundary>
  );
}
