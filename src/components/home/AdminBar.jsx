import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import ReviewAdmin from "../auth/ReviewAdmin.jsx";
import { authFetch, getAuthUser, refreshMe } from "../../utils/auth.js";

/** Only the maker sees this, at the top of the home page. The server checks again on every action. */
export default function AdminBar() {
  const [me, setMe] = useState(getAuthUser), [waiting, setWaiting] = useState(0), [open, setOpen] = useState(false);
  useEffect(() => { let on = true; if (getAuthUser()) refreshMe().then((u) => on && setMe(u)); return () => { on = false; }; }, []);
  useEffect(() => {
    if (!me?.isAdmin || open) return; let on = true;
    authFetch("/reviews/pending").then((r) => (r.ok ? r.json() : null)).then((j) => on && setWaiting(j?.reviews?.length || 0), () => {});
    return () => { on = false; };
  }, [me?.isAdmin, open]);
  if (!me?.isAdmin) return null;
  return (
    <section className="admin-bar">
      <div><b>Admin panel</b><small>Approve or delete reviews, read feedback</small></div>
      <button className="btn-p" onClick={() => setOpen(true)}>{waiting ? `Open panel (${waiting})` : "Open panel"}</button>
      {open && createPortal(<ReviewAdmin onClose={() => setOpen(false)} />, document.body)}
    </section>
  );
}
