// One count per part of the app and visit, without name or account, so the maker sees what is used.
import env from "../config/env.js";
const seen = new Set();
export function used(part) {
  if (seen.has(part) || !env.USE_API) return; seen.add(part);
  fetch(`${env.API_BASE_URL.replace(/\/$/, "")}/usage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ part }), keepalive: true }).catch(() => {});
}
