// The mind map is worked out here, not by the AI: topic → sections of the notes → points → types or steps.
// So it costs no AI time, and it can only show what the notes say.

const short = (s, max) => { const t = String(s || "").replace(/\s+/g, " ").replace(/[.:;,।\s]+$/, "").trim(); if (t.length <= max) return t; const cut = t.slice(0, max); return cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).trim() + "…"; };
const same = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** { id, label, text, kids } from a Study AI result. Results saved before the new notes still have their own map. */
export function buildTree(r) {
  const root = { id: "0", label: short(r?.title || r?.mindmap?.center || "Chapter", 70), text: r?.subject || "", kids: [] };
  if (Array.isArray(r?.sections)) {
    root.kids = r.sections.map((s, i) => {
      const seen = new Set([same(s.h)]);
      const kids = s.points.filter((p) => { const k = same(p.k); if (!k || seen.has(k)) return false; seen.add(k); return true; })
        .map((p, j) => ({ id: `0.${i}.${j}`, label: short(p.k, 48), text: p.t, kids: (p.sub || []).filter((x) => same(x) !== same(p.k)).map((x, n) => ({ id: `0.${i}.${j}.${n}`, label: short(x, 60), text: "", kids: [] })) }));
      if (s.formulas?.length) kids.push({ id: `0.${i}.f`, label: "Formulas", text: "", kids: s.formulas.map((f, n) => ({ id: `0.${i}.f.${n}`, label: short(f, 70), text: f, kids: [] })) });
      return { id: `0.${i}`, label: short(s.h, 60), text: s.about, kids };
    });
  } else root.kids = (r?.mindmap?.branches || []).map((b, i) => ({ id: `0.${i}`, label: short(b.label, 60), text: "", kids: (b.children || []).map((c, j) => ({ id: `0.${i}.${j}`, label: short(c, 80), text: String(c), kids: [] })) }));
  return root;
}

/** Everything that can be folded and starts folded: the third level always, the points too on a very big map. */
export function startFolded(root) {
  const out = new Set(), points = root.kids.reduce((n, b) => n + b.kids.length, 0);
  for (const b of root.kids) { if (points > 48) out.add(b.id); for (const p of b.kids) if (p.kids.length && points > 24) out.add(p.id); }
  return out;
}

export function wrap(text, width, measure) {
  const lines = []; let cur = "";
  for (const w of String(text).split(" ")) { const next = cur ? `${cur} ${w}` : w; if (cur && measure(next) > width) { lines.push(cur); cur = w; } else cur = next; }
  if (cur) lines.push(cur);
  return lines;
}

export const STYLE = [{ size: 18, weight: 800, max: 190, px: 20, py: 14 }, { size: 15, weight: 700, max: 170, px: 14, py: 10 }, { size: 14, weight: 600, max: 190, px: 11, py: 7 }, { size: 13, weight: 500, max: 200, px: 8, py: 5 }];
const GAP_X = 54, GAP_Y = [0, 22, 9, 5];

/**
 * Places every box. Sides are balanced by height, a parent sits in the middle of its children, and
 * boxes never overlap because every branch gets a strip of its own. measure(text, style) gives a width.
 */
export function layout(root, folded, measure, sides = 2) {
  const size = (n, d) => {
    const st = STYLE[Math.min(d, 3)], lines = wrap(n.label, st.max, (t) => measure(t, st)), kids = folded.has(n.id) ? [] : n.kids;
    const m = { node: n, d, lines, st, w: Math.ceil(Math.max(...lines.map((l) => measure(l, st)), 24)) + st.px * 2, h: Math.ceil(lines.length * st.size * 1.3) + st.py * 2, hidden: kids.length ? 0 : n.kids.length, kids: kids.map((k) => size(k, d + 1)) };
    m.span = Math.max(m.h, m.kids.reduce((s, k) => s + k.span, 0) + GAP_Y[Math.min(d + 1, 3)] * Math.max(0, m.kids.length - 1));
    return m;
  };
  const top = size(root, 0), boxes = [], lines = [];
  let right = top.kids, left = [];
  if (sides === 2 && top.kids.length > 2) {
    // reading order stays: the first topics go down the right side, the rest down the left
    const all = top.kids.reduce((s, k) => s + k.span, 0); let sum = 0, cut = 0;
    while (cut < top.kids.length - 1 && sum + top.kids[cut].span / 2 < all / 2) sum += top.kids[cut++].span;
    right = top.kids.slice(0, Math.max(1, cut)); left = top.kids.slice(Math.max(1, cut));
  }
  const place = (m, x, cy, dir, color) => {                                  // x: the edge nearest to the centre
    const bx = dir > 0 ? x : x - m.w; m.color = color;
    boxes.push({ id: m.node.id, node: m.node, d: m.d, x: bx, y: cy - m.h / 2, w: m.w, h: m.h, lines: m.lines, st: m.st, color, dir, hidden: m.hidden, folds: m.node.kids.length > 0 });
    column(m, dir > 0 ? bx + m.w : bx, cy, dir, m.kids, () => color);
  };
  const column = (m, x, cy, dir, kids, color) => {
    const gap = GAP_Y[Math.min(m.d + 1, 3)]; let y = cy - (kids.reduce((s, k) => s + k.span, 0) + gap * Math.max(0, kids.length - 1)) / 2;
    for (const k of kids) { const c = color(k), ky = y + k.span / 2; lines.push({ x1: x, y1: cy, x2: x + dir * GAP_X, y2: ky, color: c, d: k.d }); place(k, x + dir * GAP_X, ky, dir, c); y += k.span + gap; }
  };
  const nth = (k) => top.kids.indexOf(k);
  boxes.push({ id: root.id, node: root, d: 0, x: -top.w / 2, y: -top.h / 2, w: top.w, h: top.h, lines: top.lines, st: top.st, color: -1, dir: 0, hidden: 0, folds: false });
  column(top, top.w / 2, 0, 1, right, nth); column(top, -top.w / 2, 0, -1, left, nth);
  const pad = 26, x0 = Math.min(...boxes.map((b) => b.x)) - pad, y0 = Math.min(...boxes.map((b) => b.y)) - pad, x1 = Math.max(...boxes.map((b) => b.x + b.w)) + pad, y1 = Math.max(...boxes.map((b) => b.y + b.h)) + pad;
  return { boxes, lines, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
