import { useState } from "react";
import env from "../../config/env.js";
const base = env.API_BASE_URL.replace(/\/$/, "");
/** The person's photo, or the first letter of the name. `id`: someone on the leaderboard, otherwise the signed-in person. */
export default function Avatar({ name, photo, id, group = false, className = "av" }) {
  const [broken, setBroken] = useState(0);
  const src = photo && broken !== photo ? `${base}${id ? `/${group ? "groups" : "rank"}/photo/${id}` : "/auth/photo"}?v=${photo}` : "";
  return <span className={className} aria-hidden="true" translate="no">{src ? <img src={src} alt="" onError={() => setBroken(photo)} /> : (name || "?").trim().charAt(0).toUpperCase()}</span>;
}
