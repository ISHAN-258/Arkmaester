import { useEffect, useState } from "react";
import env from "../../config/env.js";

/** How many people use ARKMaester, straight from the database. Nothing is shown when the number cannot be read. */
export default function UserCount() {
  const [n, setN] = useState(null);
  useEffect(() => {
    let alive = true;
    const ask = () => { if (!document.hidden) fetch(`${env.API_BASE_URL.replace(/\/$/, "")}/stats`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (alive && Number.isInteger(j?.accounts) && j.accounts > 0) setN(j); }).catch(() => {}); };
    ask(); const every = setInterval(ask, 120e3);
    return () => { alive = false; clearInterval(every); };
  }, []);
  if (!n) return null;
  const num = (x) => x.toLocaleString("en-IN");
  return (
    <details className="users">
      <summary>
        <span><b translate="no">{num(n.accounts)}</b><span>{n.accounts === 1 ? "account" : "accounts"}</span></span>
        {n.week > 0 && <span><b translate="no">{num(n.week)}</b><span>active in the last 7 days</span></span>}
        {n.studying > 0 && <span className="live"><b translate="no">{num(n.studying)}</b><span>focusing right now</span></span>}
      </summary>
      <p>Real numbers from our database, read every 2 minutes. “Active” means an account that saved something in the last 7 days. People who use the app without an account are not counted. No names are shown.</p>
    </details>
  );
}
