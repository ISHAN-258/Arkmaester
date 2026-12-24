/** JSON from an AI answer. If the answer stops in the middle, everything that is complete is kept. */
export function parseJson(raw, info = {}) {
  const s = String(raw || ""), a = s.indexOf("{");
  if (a === -1) throw Object.assign(new Error("The AI could not answer right now. Please try again."), { status: 503 });
  const t = s.slice(a), b = t.lastIndexOf("}");
  try { return JSON.parse(t.slice(0, b + 1)); } catch { /* cut off, or something after it */ }
  info.cut = true;
  const open = []; let quoted = false, esc = false, best = null;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true;
    else if (c === "{" || c === "[") open.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") { open.pop(); best = [i + 1, [...open]]; if (!open.length) break; }
    else if (c === ",") best = [i, [...open]];
  }
  if (best) try { return JSON.parse(t.slice(0, best[0]) + best[1].reverse().join("")); } catch { /* not JSON after all */ }
  throw Object.assign(new Error("The AI's answer could not be read. Please try again."), { status: 503 });
}
