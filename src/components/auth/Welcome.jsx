import { useRef, useState } from "react";
import Mark from "../common/Mark.jsx";
import Scene from "./Scenes.jsx";
import { knownHere, logOut, pendingJoin, saveProfile, skipWelcome, toured } from "../../utils/auth.js";
import { getAuthUser } from "../../utils/auth.js";
import { setMode } from "../../utils/mode.js";
import LangSwitch from "../common/LangSwitch.jsx";
import { useTheme } from "../../hooks/useTheme.js";
import UserCount from "../common/UserCount.jsx";
import { useInstall } from "../../utils/install.js";
import { TOUR_STEPS } from "../onboarding/tour.js";
import { AuthForm } from "./AuthModal.jsx";

const still = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/** Two drawn cards. The chosen one is marked like a highlighter pen, the other steps back, then the next page comes. */
function Choices({ items, disabled }) {
  const [pick, setPick] = useState(-1), busy = useRef(false);
  const choose = (i) => {
    if (busy.current) return;
    busy.current = true; setPick(i);
    setTimeout(() => { items[i].go(); busy.current = false; setPick(-1); }, still() ? 0 : 480);
  };
  return (
    <div className={`choices${pick >= 0 ? " chosen" : ""}`}>
      {items.map((c, i) => <button key={c.title} type="button" className={`choice${pick === i ? " on" : ""}`} style={{ "--i": i }} disabled={disabled} onClick={() => choose(i)}><Scene name={c.scene} /><span><b>{c.title}</b>{c.text}</span></button>)}
    </div>
  );
}
const ORDER = ["tour", "login", "who", "code", "me", "org", "orgname", "auth", "form"];

/** First screen on a new device: short tour, who it is for, then log in, sign up or skip.
    Accounts made before this question existed only answer who it is for. */
export default function Welcome({ onSkip }) {
  const user = getAuthUser();
  const back2login = !user && !pendingJoin.get() && knownHere.get();
  const [step, setStep] = useState(() => (back2login ? "login" : user || toured.get() ? (pendingJoin.get() && !user ? "auth" : "who") : "tour"));
  const [slide, setSlide] = useState(0);
  const [profile, setProfile] = useState(() => (pendingJoin.get() ? { joinCode: pendingJoin.get() } : null));
  const [form, setForm] = useState("");
  const [code, setCode] = useState("");
  const [orgName, setOrgName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const app = useInstall();
  useTheme();

  const seen = () => { toured.set(); setStep(profile?.joinCode ? "auth" : "who"); };
  async function finish(p) {
    setBusy(true); setError("");
    try { await saveProfile(p); window.location.reload(); } catch (e) { setError(e.message); setBusy(false); }
  }
  function choose(p) {
    setProfile(p); setError("");
    if (p.accountType === "individual") setMode(p.role);
    if (!user) return setStep("auth");
    if (p.accountType === "org") return setStep("orgname");
    finish(p);
  }
  const back = (to) => <button className="welcome-back" onClick={() => { setError(""); setStep(to); }}>Back</button>;

  let body;
  if (step === "tour") {
    const t = TOUR_STEPS[slide], last = slide === TOUR_STEPS.length - 1;
    body = (
      <div className="tour" key={slide}>
        <Scene name={t.scene} />
        <h1>{t.title}</h1>
        <p>{t.desc}</p>
        <div className="tour-dots" role="img" aria-label={`Step ${slide + 1} of ${TOUR_STEPS.length}`}>{TOUR_STEPS.map((_, i) => <i key={i} className={i <= slide ? "on" : ""} />)}</div>
        <div className="welcome-acts">
          <button className="btn-p" onClick={() => (last ? seen() : setSlide(slide + 1))}>{last ? "Get started" : "Next"}</button>
          {!last && <button className="welcome-skip" onClick={seen}>Skip the tour</button>}
        </div>
      </div>
    );
  } else if (step === "login") {
    body = (
      <div className="welcome-form">
        <AuthForm initial="login" titleId="welcome-title" only />
        <button className="welcome-skip" onClick={() => setStep("who")}>I am new here</button>
      </div>
    );
  } else if (step === "who") {
    body = (
      <>
        <h1>Who is this for?</h1>
        <p>{user ? "One quick question, so you see only what you need." : "You will see only the tools you need. This is asked once."}</p>
        <div className="welcome-acts">
          <Choices items={[
            { scene: "me", title: "Just me", text: "I study or work, and want to plan and focus better.", go: () => setStep("me") },
            { scene: "org", title: "An organisation", text: "I run a school, coaching or office and want everyone's reports.", go: () => setStep("org") },
          ]} />
          <button className="welcome-skip" onClick={() => setStep("code")}>I have a code from my organisation</button>
          {back2login && back("login")}
          {user && <button className="welcome-back" onClick={() => logOut().then(() => window.location.reload(), () => setError("Could not log out. Check your internet."))}>Log out</button>}
        </div>
      </>
    );
  } else if (step === "me") {
    body = (
      <>
        <h1>What fills your day?</h1>
        <p>The words and tools change to fit you.</p>
        <div className="welcome-acts">
          <Choices disabled={busy} items={[
            { scene: "student", title: "I am a student", text: "Notes from chapters, flashcards, timer and planner.", go: () => choose({ accountType: "individual", role: "student" }) },
            { scene: "office", title: "I work in an office", text: "Read documents, turn meetings into tasks, plan the day.", go: () => choose({ accountType: "individual", role: "office" }) },
          ]} />
          {back("who")}
        </div>
      </>
    );
  } else if (step === "org") {
    body = (
      <>
        <h1>What kind of organisation?</h1>
        <p>You become its admin. Others join with your code, and their weekly reports come to you.</p>
        <div className="welcome-acts">
          <Choices disabled={busy} items={[
            { scene: "education", title: "Education", text: "School, college, coaching or tuition. Members are students.", go: () => choose({ accountType: "org", orgKind: "education" }) },
            { scene: "team", title: "Office team", text: "Company, shop, agency or firm. Members are employees.", go: () => choose({ accountType: "org", orgKind: "office" }) },
          ]} />
          {back("who")}
        </div>
      </>
    );
  } else if (step === "orgname") {
    body = (
      <form className="auth-form" onSubmit={(e) => { e.preventDefault(); finish({ ...profile, orgName }); }}>
        <h1>Name of your organisation</h1>
        <label>Name<input value={orgName} onChange={(e) => setOrgName(e.target.value)} required minLength={2} maxLength={80} autoFocus /></label>
        <button className="btn-p auth-submit" disabled={busy}>Create organisation</button>
        {back("org")}
      </form>
    );
  } else if (step === "code") {
    body = (
      <form className="auth-form" onSubmit={(e) => {
        e.preventDefault(); const c = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (c.length !== 8) return setError("The code has 8 letters and numbers.");
        pendingJoin.set(c); setProfile({ joinCode: c }); setError("");
        if (user) finish({ joinCode: c }); else setStep("auth");
      }}>
        <h1>Enter your code</h1>
        <p>Your teacher or office admin has it.</p>
        <label>Code<input className="code-input" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" required maxLength={12} autoFocus /></label>
        <button className="btn-p auth-submit" disabled={busy}>Continue</button>
        {back("who")}
      </form>
    );
  } else if (form) {
    body = (
      <div className="welcome-form">
        <AuthForm key={form} initial={form} titleId="welcome-title" profile={profile} />
        <button className="welcome-back" onClick={() => setForm("")}>Back</button>
      </div>
    );
  } else {
    const alone = profile?.accountType === "individual";
    body = (
      <>
        <h1>{profile?.joinCode ? "Join your organisation" : alone ? "Keep your work safe" : "Create your admin account"}</h1>
        <p>{profile?.joinCode ? `Code ${profile.joinCode}. You need an account of your own to join.` : alone ? "With an account, your tasks, notes and streak open on any phone or laptop." : "Reports of private people need a safe login, so an account is required here."}</p>
        <div className="welcome-acts">
          <button className="btn-p" onClick={() => setForm("signup")}>Create an account</button>
          <button className="btn-o" onClick={() => setForm("login")}>Log in</button>
          {alone && <button className="welcome-skip" onClick={() => { skipWelcome(); onSkip(); }}>Skip for now</button>}
          <button className="welcome-back" onClick={() => { pendingJoin.clear(); setProfile(null); setStep(profile?.joinCode ? "who" : alone ? "me" : "org"); }}>Back</button>
        </div>
        {alone && <small>If you skip, your work stays only in this browser. Clearing the browser or changing the phone deletes it.</small>}
      </>
    );
  }

  // pages slide on from the right, and back from the left
  const now = ORDER.indexOf(step === "auth" && form ? "form" : step), last = useRef(now), dir = useRef("on");
  if (now !== last.current) { dir.current = now < last.current ? "back" : "on"; last.current = now; }
  const wide = ["who", "me", "org"].includes(step);

  return (
    <main className="welcome">
      <div className={`welcome-in${wide ? " wide" : ""}`}>
        <div className="welcome-brand">
          <Mark size={34} />ARKMaester
          {app.how === "button" && <button className="btn-o welcome-install" onClick={app.install}>Install app</button>}
        </div>
        <LangSwitch className="welcome-lang" />
        {app.how === "ios" && step === "who" && <div className="ios-hint">To install: tap Share in Safari, then “Add to Home Screen”.</div>}
        <div className={`turn ${dir.current}`} key={`${step}${form}`}>{body}</div>
        {error && <div className="auth-error" role="alert" style={{ marginTop: "1rem" }}>{error}</div>}
        <UserCount />
      </div>
    </main>
  );
}
