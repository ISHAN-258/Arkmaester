import { useCallback, useEffect, useState } from "react";
import { authFetch, getAuthUser } from "./auth.js";

export async function orgCall(path = "", body) {
  const res = await authFetch(`/org${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The server did not answer. Wait a minute and try again.");
  return data;
}

/** The organisation this account belongs to, or null. */
export function useOrg() {
  const [org, setOrg] = useState(undefined);
  const load = useCallback(() => (getAuthUser() ? orgCall().then((d) => setOrg(d.org), () => setOrg(null)) : setOrg(null)), []);
  useEffect(() => { load(); }, [load]);
  return [org, load];
}
