import { useState } from "react";
import { createPortal } from "react-dom";
import { getAuthUser } from "../../utils/auth.js";
import { useInstall } from "../../utils/install.js";
import AuthModal from "../auth/AuthModal.jsx";

const KEY = "ark:noinstall";
/** Thin strips under the top bar: work is not saved online, and the app can be installed. */
export default function Notices() {
  const app = useInstall();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(() => { try { return !!localStorage.getItem(KEY); } catch { return false; } });
  const guest = !getAuthUser(), offer = app.how && !hidden;
  if (!guest && !offer) return null;
  return (
    <div className="notices">
      {guest && <div className="notice warn" role="status"><span>Not saved online. Your work can be lost if this browser is cleared.</span><button onClick={() => setOpen(true)}>Log in</button></div>}
      {offer && (
        <div className="notice"><span>{app.how === "ios" ? "Install: tap Share, then “Add to Home Screen”." : "Use ARKMaester as an app on this device."}</span>
          {app.how === "button" && <button onClick={app.install}>Install</button>}
          <button className="x" aria-label="Hide" onClick={() => { try { localStorage.setItem(KEY, "1"); } catch {} setHidden(true); }}>✕</button>
        </div>
      )}
      {open && createPortal(<AuthModal onClose={() => setOpen(false)} initial="signup" />, document.body)}
    </div>
  );
}
