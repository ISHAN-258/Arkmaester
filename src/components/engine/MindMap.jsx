// Radial mind map drawn in SVG: centre topic, branches around it, points on each branch.
export default function MindMap({ data }) {
  const branches = (data?.branches || []).slice(0, 7);
  if (!branches.length) return <p className="suite-muted">No mind map in this result.</p>;
  const W = 900, H = 620, cx = W / 2, cy = H / 2;
  const R1 = 190;
  const palette = ["#8b8cf8", "#34d399", "#f59e0b", "#f472b6", "#38bdf8", "#a78bfa", "#fb7185"];

  const wrap = (t, n = 18) => {
    const words = String(t || "").split(/\s+/); const lines = []; let cur = "";
    for (const w of words) { if ((cur + " " + w).trim().length > n && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
    if (cur) lines.push(cur);
    return lines.slice(0, 3);
  };

  return (
    <div className="mm-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Mind map of ${data.center}`}>
        {branches.map((b, i) => {
          const ang = (i / branches.length) * Math.PI * 2 - Math.PI / 2;
          const bx = cx + Math.cos(ang) * R1, by = cy + Math.sin(ang) * R1 * 0.78;
          const col = palette[i % palette.length];
          const kids = (b.children || []).slice(0, 4);
          return (
            <g key={i}>
              <path d={`M${cx},${cy} Q${(cx + bx) / 2},${cy} ${bx},${by}`} stroke={col} strokeWidth="3" fill="none" opacity=".7" />
              {kids.map((k, j) => {
                const spread = 0.42;
                const a2 = ang + (kids.length > 1 ? (j / (kids.length - 1) - 0.5) * spread * 2 : 0);
                const kx = cx + Math.cos(a2) * (R1 + 120), ky = cy + Math.sin(a2) * (R1 + 120) * 0.78;
                const right = Math.cos(a2) >= 0;
                return (
                  <g key={j}>
                    <line x1={bx} y1={by} x2={kx} y2={ky} stroke={col} strokeWidth="1.5" opacity=".5" />
                    <circle cx={kx} cy={ky} r="4" fill={col} />
                    <text x={kx + (right ? 8 : -8)} y={ky + 4} textAnchor={right ? "start" : "end"} className="mm-kid">
                      {wrap(k, 22).map((l, n) => <tspan key={n} x={kx + (right ? 8 : -8)} dy={n ? 14 : 0}>{l}</tspan>)}
                    </text>
                  </g>
                );
              })}
              <rect x={bx - 70} y={by - 22} width="140" height="44" rx="12" className="mm-box" />
              <rect x={bx - 70} y={by - 22} width="140" height="44" rx="12" fill={col} fillOpacity=".18" stroke={col} />
              <text x={bx} y={by + (wrap(b.label, 16).length > 1 ? -2 : 5)} textAnchor="middle" className="mm-branch">
                {wrap(b.label, 16).slice(0, 2).map((l, n) => <tspan key={n} x={bx} dy={n ? 15 : 0}>{l}</tspan>)}
              </text>
            </g>
          );
        })}
        <rect x={cx - 95} y={cy - 32} width="190" height="64" rx="18" className="mm-center-box" />
        <text x={cx} y={cy + (wrap(data.center, 18).length > 1 ? -3 : 6)} textAnchor="middle" className="mm-center">
          {wrap(data.center, 18).slice(0, 2).map((l, n) => <tspan key={n} x={cx} dy={n ? 18 : 0}>{l}</tspan>)}
        </text>
      </svg>
    </div>
  );
}
