import { useState } from "react";
import { logOut, pendingJoin, saveProfile, skipWelcome, toured } from "../../utils/auth.js";
import { getAuthUser } from "../../utils/auth.js";
import { setMode } from "../../utils/mode.js";
import { useTheme } from "../../hooks/useTheme.js";
import { useInstall } from "../../utils/install.js";
import { TOUR_STEPS } from "../onboarding/tour.js";
import { AuthForm } from "./AuthModal.jsx";

function Choice({ title, text, onClick, disabled }) {
  return <button className="choice" onClick={onClick} disabled={disabled}><b>{title}</b><span>{text}</span></button>;
}

/** First screen on a new device: short tour, who it is for, then log in, sign up or skip.
    Accounts made before this question existed only answer who it is for. */
export default function Welcome({ onSkip }) {
  const user = getAuthUser();
  const [step, setStep] = useState(() => (user || toured.get() ? (pendingJoin.get() && !user ? "auth" : "who") : "tour"));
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
        <div className="tour-icon" aria-hidden="true">{t.icon}</div>
        <h1>{t.title}</h1>
        <p>{t.desc}</p>
        <div className="tour-dots" aria-label={`Step ${slide + 1} of ${TOUR_STEPS.length}`}>{TOUR_STEPS.map((_, i) => <i key={i} className={i <= slide ? "on" : ""} />)}</div>
        <div className="welcome-acts">
          <button className="btn-p" onClick={() => (last ? seen() : setSlide(slide + 1))}>{last ? "Get started" : "Next"}</button>
          {!last && <button className="welcome-skip" onClick={seen}>Skip the tour</button>}
        </div>
      </div>
    );
  } else if (step === "who") {
    body = (
      <>
        <h1>Who is this for?</h1>
        <p>{user ? "One quick question, so you see only what you need." : "You will see only the tools you need. This is asked once."}</p>
        <div className="welcome-acts">
          <Choice title="Just me" text="I study or work, and want to plan and focus better." onClick={() => setStep("me")} />
          <Choice title="An organisation" text="I run a school, college, coaching or office and want everyone's reports." onClick={() => setStep("org")} />
          <button className="welcome-skip" onClick={() => setStep("code")}>I have a code from my organisation</button>
          {user && <button className="welcome-back" onClick={() => logOut().then(() => window.location.reload(), () => setError("Could not log out. Check your internet."))}>Log out</button>}
        </div>
      </>
    );
  } else if (step === "me") {
    body = (
      <>
        <h1>What do you do?</h1>
        <div className="welcome-acts">
          <Choice title="I am a student" text="Study notes from chapters, flashcards, timer and planner." disabled={busy} onClick={() => choose({ accountType: "individual", role: "student" })} />
          <Choice title="I work in an office" text="Read documents, turn meetings into tasks, plan the day." disabled={busy} onClick={() => choose({ accountType: "individual", role: "office" })} />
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
          <Choice title="Education" text="School, college, coaching or tuition. Members are students." onClick={() => choose({ accountType: "org", orgKind: "education" })} />
          <Choice title="Office team" text="Company, shop, agency or firm. Members are employees." onClick={() => choose({ accountType: "org", orgKind: "office" })} />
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

  return (
    <div className="welcome">
      <div className="welcome-in">
        <div className="welcome-brand">
          <span aria-hidden="true">A</span>ARKMaester
          {app.how === "button" && <button className="btn-o welcome-install" onClick={app.install}>Install app</button>}
        </div>
        {app.how === "ios" && step === "who" && <div className="ios-hint">To install: tap Share in Safari, then “Add to Home Screen”.</div>}
        {body}
        {error && <div className="auth-error" role="alert" style={{ marginTop: "1rem" }}>{error}</div>}
      </div>
    </div>
  );
}
