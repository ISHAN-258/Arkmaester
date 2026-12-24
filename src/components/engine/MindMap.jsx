import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { buildTree, layout, startFolded } from "../../utils/mindmap.js";
import { downloadBlob } from "../../utils/export.js";

const COLORS = ["#5b5ce2", "#0f9d6b", "#d97706", "#db2777", "#0284c7", "#9333ea", "#dc2626", "#4d7c0f"];
const FONT = "system-ui, 'Noto Sans Devanagari', sans-serif";
let pen;
const measure = (t, st) => { pen ||= document.createElement("canvas").getContext("2d"); if (!pen) return t.length * st.size * 0.56; pen.font = `${st.weight} ${st.size}px ${FONT}`; return pen.measureText(t).width; };

function Drawing({ map, svgRef, scale, picked, onPick }) {
  const c = (i) => (i < 0 ? "#1d1d33" : COLORS[i % COLORS.length]);
  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" width={map.w * scale} height={map.h * scale} viewBox={`${map.x} ${map.y} ${map.w} ${map.h}`} fontFamily={FONT} role="group" aria-label="Mind map">
      <rect x={map.x} y={map.y} width={map.w} height={map.h} fill="#fbfbfe" />
      {map.lines.map((l, i) => { const mid = (l.x1 + l.x2) / 2; return <path key={i} d={`M${l.x1},${l.y1} C${mid},${l.y1} ${mid},${l.y2} ${l.x2},${l.y2}`} stroke={c(l.color)} strokeWidth={[0, 4, 2.2, 1.5][Math.min(l.d, 3)]} fill="none" opacity={l.d === 1 ? 0.9 : 0.6} />; })}
      {map.boxes.map((b) => {
        const col = c(b.color), full = b.d < 2, on = picked === b.id;
        return (
          <g key={b.id} role="button" tabIndex={0} aria-label={b.node.label} style={{ cursor: "pointer" }} onClick={() => onPick(b)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(b); } }}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={b.d === 0 ? 18 : b.d === 3 ? 6 : 11} fill={full ? col : b.d === 2 ? "#ffffff" : "#fbfbfe"} stroke={on ? "#111" : col} strokeWidth={on ? 3 : b.d === 2 ? 1.6 : 0} />
            <text x={b.x + b.w / 2} fontSize={b.st.size} fontWeight={b.st.weight} textAnchor="middle" fill={full ? "#fff" : "#1d1d33"}>
              {b.lines.map((t, i) => <tspan key={i} x={b.x + b.w / 2} y={b.y + b.st.py + b.st.size * (0.98 + i * 1.3)}>{t}</tspan>)}
            </text>
            {b.hidden > 0 && <g><circle cx={b.dir > 0 ? b.x + b.w + 11 : b.x - 11} cy={b.y + b.h / 2} r="10" fill={col} /><text x={b.dir > 0 ? b.x + b.w + 11 : b.x - 11} y={b.y + b.h / 2 + 4} fontSize="11" fontWeight="700" textAnchor="middle" fill="#fff">{b.hidden}</text></g>}
          </g>
        );
      })}
    </svg>
  );
}

/** Tap a box to read what the notes say about it; the button in that note opens or closes its branches. */
export default function MindMap({ data }) {
  const tree = useMemo(() => buildTree(data), [data]);
  const [folded, setFolded] = useState(() => startFolded(tree));
  const [picked, setPicked] = useState(null), [full, setFull] = useState(false), [zoom, setZoom] = useState(null), [room, setRoom] = useState(700);
  const box = useRef(null), svg = useRef(null);
  const narrow = room < 620;
  const map = useMemo(() => layout(tree, folded, measure, narrow ? 1 : 2), [tree, folded, narrow]);
  const fit = Math.min(1.1, (room - 4) / map.w), scale = zoom ?? Math.max(fit, narrow ? 0.72 : 0.62);

  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const see = () => setRoom(el.clientWidth || 700); see();
    if (typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(see); o.observe(el); return () => o.disconnect();
  }, []);
  // start at the chapter name
  useEffect(() => { const el = box.current; if (!el) return; el.scrollLeft = narrow ? 0 : (-map.x * scale) - el.clientWidth / 2; el.scrollTop = (-map.y * scale) - el.clientHeight / 2; }, [narrow, full, tree]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!full) return; const off = (e) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", off); document.documentElement.classList.add("cam-live"); return () => { window.removeEventListener("keydown", off); document.documentElement.classList.remove("cam-live"); };
  }, [full]);

  if (!tree.kids.length) return <p className="suite-muted">No mind map in this result.</p>;
  const toggle = (id) => setFolded((f) => { const n = new Set(f); if (!n.delete(id)) n.add(id); return n; });
  const allOpen = folded.size === 0;
  const step = (by) => { const el = box.current, z = Math.min(2.2, Math.max(0.25, scale * by)), k = z / scale, x = (el.scrollLeft + el.clientWidth / 2) * k, y = (el.scrollTop + el.clientHeight / 2) * k; setZoom(z); requestAnimationFrame(() => { el.scrollLeft = x - el.clientWidth / 2; el.scrollTop = y - el.clientHeight / 2; }); };
  const save = () => {
    const copy = svg.current.cloneNode(true), k = Math.min(2, 8000 / Math.max(map.w, map.h)); copy.setAttribute("width", map.w); copy.setAttribute("height", map.h);
    const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = map.w * k; c.height = map.h * k; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); c.toBlob((b) => b && downloadBlob(b, "mind-map.png"), "image/png"); };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  };
  const p = picked && map.boxes.find((b) => b.id === picked.id) ? picked : null;
  return (
    <div className={`mm${full ? " full" : ""}`}>
      <div className="mm-bar">
        <button onClick={() => step(1 / 1.25)} aria-label="Smaller">−</button><button onClick={() => step(1.25)} aria-label="Bigger">+</button>
        <button onClick={() => { setZoom(fit); }}>Fit</button>
        <button onClick={() => setFolded(allOpen ? new Set(tree.kids.map((b) => b.id)) : new Set())}>{allOpen ? "Close all" : "Open all"}</button>
        <button onClick={save}>Save picture</button>
        <button onClick={() => { setFull(!full); setZoom(null); }}>{full ? "Close" : "Full screen"}</button>
      </div>
      <div className="mm-wrap" ref={box}><Drawing map={map} svgRef={svg} scale={scale} picked={p?.id} onPick={(b) => { setPicked(b); if (folded.has(b.id)) toggle(b.id); }} /></div>
      {p ? (
        <div className="mm-note" role="status">
          <div><b>{p.node.label}</b>{p.node.text && p.node.text !== p.node.label && <p>{p.node.text}</p>}</div>
          {p.folds && <button className="btn-o suite-mini" onClick={() => toggle(p.id)}>{folded.has(p.id) ? `Open ${p.node.kids.length} branches` : "Close branches"}</button>}
        </div>
      ) : <p className="suite-muted mm-hint">Tap any box to read its note.</p>}
    </div>
  );
}
