import UpdateBar from "./components/common/UpdateBar.jsx";
import { useEffect, useRef, useState } from "react";
import { AppProvider, useApp } from "./context/AppContext.jsx";
import { usePoseDetection } from "./hooks/usePoseDetection.js";
import { useRoundNotes } from "./hooks/useRoundNotes.js";
import { fmtTime } from "./utils/helpers.js";
import { useTimer } from "./hooks/useTimer.js";
import { useLaptopSide, usePhoneWait } from "./hooks/useLive.js";
import { used } from "./utils/usage.js";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts.js";
import { storageGet, storageSet, KEYS } from "./utils/storage.js";

import ErrorBoundary  from "./components/common/ErrorBoundary.jsx";
import Welcome        from "./components/auth/Welcome.jsx";
import { authFetch, getAuthUser, isOrgAdmin, needsWelcome, pendingJoin } from "./utils/auth.js";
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
import Mark from "./components/common/Mark.jsx";
import RankPage from "./components/rank/RankPage.jsx";
import Guide from "./components/onboarding/Guide.jsx";
import { uiLang, useLang } from "./i18n/lang.js";
import { useMode }    from "./utils/mode.js";
import { SessionToast, ReportModal, NotesModal } from "./components/modals/SessionModals.jsx";

function LoadingScreen() {
  return <div className="loading" role="status" aria-label="Loading"><Mark size={72} /><i /></div>;
}

function InnerApp() {
  const { page, setPage, pomoMins, activeSubjId, setActiveSubjId, handleSessionComplete, tasks, loaded, reloadDistractions, sessionLog, subjects, updateSessionNotes, addDistraction, removeDistraction, tracks, saveTrack } = useApp();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [guideAsk, setGuideAsk] = useState(0);
  const [setupKnown, setSetupKnown] = useState(false);

  const [mode] = useMode();
  const [org, reloadOrg] = useOrg();
  const [picked, setPicked] = useState("");
  const [joining, setJoining] = useState(() => (getAuthUser() && !isOrgAdmin() ? pendingJoin.get() : ""));
  const timerState = useTimer({ pomoMins, activeSubjId, setActiveSubjId, onSessionComplete: handleSessionComplete, ready: loaded });

  const cam = usePoseDetection({ onDistraction: addDistraction, onUndo: removeDistraction, onSession: saveTrack });
  // The round is over (finished, skipped or reset, not paused): the camera goes off too
  const roundOn = timerState.running && timerState.mode === "focus", wasOn = useRef(false), paused = !timerState.running && timerState.mode === "focus" && timerState.tl < timerState.total, stopCam = cam.stop;
  useEffect(() => { if (roundOn) { wasOn.current = true; return; } if (paused || !wasOn.current) return; wasOn.current = false; if (cam.active) { stopCam(); } }, [roundOn, paused, cam.active, stopCam]);
  const rec = useRoundNotes({ ready: loaded && !isOrgAdmin(), sessionLog, subjects, activeSubjId, updateSessionNotes });

  useEffect(() => { try { if (loaded && getAuthUser() && !isOrgAdmin() && localStorage.getItem("ark:group")) setPage("rank"); } catch {} }, [loaded, setPage]);

  const phone = useLaptopSide(timerState, reloadDistractions);
  usePhoneWait({ page, setPage, ready: loaded });

  useKeyboardShortcuts({ timerState, setPage });

  // Check onboarding
  useEffect(() => {
    if (!loaded || isOrgAdmin()) return;
    storageGet(KEYS.ONBOARDED, null).then((seen) => {
      if (!seen) setShowOnboarding(true);
      setSetupKnown(true);
    });
  }, [loaded]);

  useEffect(() => { if (loaded) used(page); }, [loaded, page]);
  const saveCam = cam.save; useEffect(() => { saveCam(); }, [page, saveCam]);           // the report shows the newest state
  // Friends in a group see that a round is running
  const ends = timerState.running && timerState.mode === "focus";
  const told = useRef(false);
  useEffect(() => {
    if (!getAuthUser() || isOrgAdmin() || (!ends && !told.current)) return; told.current = ends;
    authFetch("/groups/studying", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ until: ends ? Date.now() + timerState.tl * 1000 : 0 }) }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ends]);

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

      {showHelp && <HowItWorksModal onClose={() => setShowHelp(false)} onGuide={isOrgAdmin() ? null : () => { setShowHelp(false); setGuideAsk((n) => n + 1); }} />}
      <Guide ready={setupKnown && !showOnboarding && !showHelp && !joining} ask={guideAsk} />

      <Navbar timerState={timerState} onOpenHelp={() => setShowHelp(true)} org={org} onOrgChange={reloadOrg} />
      <UpdateBar />
      {phone?.state === "up" && timerState.running && timerState.mode === "focus" && <div className="update-bar phone-up" role="alert"><span>Your phone is in your hand. Put it back on the table.</span></div>}
      {rec.phase === "on" && page !== "study" && <div className="update-bar rn-bar" role="status"><span>{`Listening for your notes, ${fmtTime(rec.secs)}`}</span><button onClick={() => { rec.end(); setPage("study"); }}>End</button></div>}
      {cam.active && page !== "tracker" && page !== "study" && <div className={`update-bar cam-bar${cam.alert ? " phone-up" : ""}`} role="status"><span>{`Camera on: ${cam.status}`}</span><button onClick={() => setPage("tracker")}>Open</button></div>}
      <main>
        <p className="sheet-date"><span>Date</span> <b translate="no">{new Date().toLocaleDateString(uiLang() === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" })}</b></p>
        <Notices />
        {page === "home"     && <HomePage org={org} onOpenHelp={() => setShowHelp(true)} />}
        {org?.admin && page === "team"    && <TeamPage org={org} reload={reloadOrg} openReport={(id) => { setPicked(id); setPage("reports"); }} />}
        {org?.admin && page === "reports" && <MemberReports org={org} picked={picked} setPicked={setPicked} />}
        {org?.admin && page === "notices" && <NoticesPage org={org} reload={reloadOrg} />}
        {org === null && ["team", "reports", "notices"].includes(page) && <div className="page"><div className="suite-card empty"><h3>Your organisation could not be loaded</h3><p>Check your internet and try again.</p><button className="btn-p" onClick={reloadOrg}>Try again</button></div></div>}
        {page === "study"    && <TimerPage timerState={timerState} phone={phone} rec={rec} cam={cam} />}
        {page === "tracker"  && <TrackerPage timerState={timerState} phone={phone} cam={cam} />}
        {page === "planner"  && <PlannerPage />}
        {page === "insights" && <InsightsPage />}
        {page === "history"  && <HistoryPage />}
        {page === "chat"     && <AIChatPage />}
        {page === "engine"   && <EnginePage kind="material" />}
        {page === "meeting"  && (mode === "office" ? <EnginePage kind="meeting" /> : <EnginePage kind="material" />)}
        {page === "report"   && <ReportPage org={org} tracks={tracks} timerState={timerState} />}
        {page === "rank"     && !isOrgAdmin() && <RankPage />}
        {page === "revise"   && <RevisePage />}
      </main>

      <SessionToast />
      <ReportModal />
      <NotesModal rec={rec} />
    </>
  );
}

// Links from outside: an invite (?join=CODE) and a password reset (#reset=…). Neither stays in the address bar.
const url = new URL(window.location.href);
const resetToken = url.hash.startsWith("#reset=") ? url.hash.slice(7) : "";
const invite = (url.searchParams.get("join") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
if (invite.length === 8) pendingJoin.set(invite);
const group = (url.searchParams.get("group") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
if (group.length === 8) try { localStorage.setItem("ark:group", group); } catch {}
if (resetToken || ["join", "go", "group"].some((k) => url.searchParams.has(k))) window.history.replaceState(null, "", url.pathname);

export default function App() {
  const [reset, setReset] = useState(resetToken);
  const [welcome, setWelcome] = useState(needsWelcome);
  useLang();                                               // another language: draw everything again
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
