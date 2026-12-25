// Small drawings for the first screens. Shapes only, coloured by the theme; the movement is in styles/desk.css.
// "d" sets when a part appears, so each drawing builds up in the order you would do it.
const at = (d) => ({ "--d": `${d}s` });
const Lamp = ({ x = 0, y = 0, s = 1, d = 0.3 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className="glow" style={at(d)} d="M49 26 20 84h84Z" />
    <path className="ln" d="M8 84h22M19 84 10 50l26-28" />
    <path className="mk" d="m30 13 24 14-26 7Z" />
  </g>
);
const Lines = ({ x, y, w, n = 3, gap = 8, d = 0.6 }) => Array.from({ length: n }, (_, i) => <path key={i} className="write" pathLength="1" style={at(d + i * 0.28)} d={`M${x} ${y + i * gap}h${w - (i === n - 1 ? w * 0.4 : 0)}`} />);
const Person = ({ x, y, d, c = "pp" }) => <g className="rise" style={at(d)}><circle className={c} cx={x} cy={y} r="7.5" /><path className={c} d={`M${x - 13} ${y + 25}c0-10 5-15 13-15s13 5 13 15Z`} /></g>;

const S = {
  me: <><Lamp x={22} y={12} s={1.05} /><path className="ln" d="M8 100h184" /><path className="pp rise" style={at(0.45)} d="M86 99c12-7 26-7 38 0V72c-12-7-26-7-38 0Zm38 0c12-7 26-7 38 0V72c-12-7-26-7-38 0Z" /><g><Lines x={92} y={78} w={26} d={0.9} n={2} /><Lines x={130} y={78} w={26} d={1.4} n={2} /></g><path className="ln" d="M124 72v27" /></>,
  org: <>{[8, 72, 136].map((x, i) => <g key={x}><Lamp x={x} y={40} s={0.5} d={0.3 + i * 0.4} /><path className="ln" d={`M${x} 84h54M${x + 6} 84v18M${x + 48} 84v18`} /><path className="pp rise" style={at(0.45 + i * 0.4)} d={`M${x + 26} 83v-9h20v9Z`} /></g>)}<path className="write" pathLength="1" style={at(1.6)} d="M22 30c40-22 116-22 156 0" /></>,
  student: <><path className="ln" d="M8 104h184" /><path className="br" d="M44 104V92h100v12Z" /><path className="lf" d="M52 92V81h88v11Z" /><path className="pp" d="M46 80c18-9 36-9 54 0V40c-18-9-36-9-54 0Zm54 0c18-9 36-9 54 0V40c-18-9-36-9-54 0Z" /><Lines x={56} y={48} w={34} n={3} d={0.4} /><path className="flip" d="M100 80c18-9 36-9 54 0V40c-18-9-36-9-54 0Z" /><path className="ln" d="M100 40v40" /><g className="pen"><path className="mk" d="m150 34 7 7-26 26-9 2 2-9Z" /></g></>,
  office: <><path className="ln" d="M8 104h184" /><path className="pp" d="M58 38h84v54H58Z" /><path className="ln" d="M48 100h104l-8-8H56Z" />{[[70, 20], [86, 30], [102, 24], [118, 40]].map(([x, h], i) => <path key={x} className={`${i === 3 ? "mk" : "bl"} grow`} style={at(0.4 + i * 0.16)} d={`M${x} 86v-${h}h10v${h}Z`} />)}<path className="br" d="M164 104V86h18v18Z" /><path className="ln" d="M182 90h6v8h-6" /><path className="steam" d="M169 80c-4-5 4-8 0-13M177 80c-4-5 4-8 0-13" /><path className="pp rise" style={at(0.7)} d="m14 100 3-32 24 2-3 32Z" /><Lines x={21} y={78} w={14} d={1} /></>,
  education: <><path className="lf" d="M30 14h140v60H30Z" /><path className="ln" d="M30 14h140v60H30ZM24 78h152" /><path className="chalk" pathLength="1" style={at(0.4)} d="M48 60 62 28l14 32M53 49h18" /><path className="chalk" pathLength="1" style={at(1)} d="M94 34h54M94 46h54M94 58h30" /><Person x={52} y={90} d={0.5} /><Person x={100} y={90} d={0.7} c="mk" /><Person x={148} y={90} d={0.9} /></>,
  team: <><path className="write" pathLength="1" style={at(0.9)} d="M100 44v14M42 72V58h116v14M100 58v14" /><g className="rise" style={at(0.2)}><rect className="mk" x="74" y="12" width="52" height="32" rx="3" /></g>{[16, 74, 132].map((x, i) => <g key={x} className="rise" style={at(1.1 + i * 0.18)}><rect className="pp" x={x} y="72" width="52" height="34" rx="3" /><path className="ln" d={`M${x + 9} 84h20M${x + 9} 94h32`} /></g>)}</>,
  plan: <><g className="wave">{[14, 34, 54, 30, 46, 20].map((h, i) => <rect key={i} className="mk" style={at(i * 0.12)} x={12 + i * 9} y={60 - h / 2} width="5" height={h} rx="2.5" />)}</g><path className="pp" d="M84 10h100v100H84Z" /><path className="margin" d="M102 10v100" />{[30, 52, 74, 96].map((y, i) => <g key={y}><path className="write" pathLength="1" style={at(0.5 + i * 0.35)} d={`M110 ${y}h${[60, 46, 56, 34][i]}`} /><path className="tick" pathLength="1" style={at(1.9 + i * 0.35)} d={`m89 ${y - 1} 3 4 6-8`} /></g>)}</>,
  focus: <><circle className="ring0" cx="76" cy="60" r="44" /><circle className="ring" pathLength="1" cx="76" cy="60" r="44" /><path className="ln" d="M76 34v26l16 10" /><g className="away"><rect className="pp" x="140" y="36" width="32" height="56" rx="5" /><path className="br" d="M146 48h20v20h-20Z" /><path className="ln" d="M152 84h8" /></g></>,
  notes: <><g className="rise" style={at(0.1)}><path className="pp" d="M12 14h58v92H12Z" /><Lines x={22} y={30} w={38} n={7} gap={10} d={0.3} /></g><path className="write" pathLength="1" style={at(1.3)} d="M76 60h20M126 60c14 0 10-34 24-34M126 60h24M126 60c14 0 10 34 24 34" /><g className="rise" style={at(1.2)}><rect className="mk" x="96" y="48" width="30" height="24" rx="3" /></g>{[16, 50, 84].map((y, i) => <g key={y} className="rise" style={at(1.6 + i * 0.2)}><rect className={["bl", "lf", "br"][i]} x="150" y={y} width="40" height="20" rx="3" /></g>)}</>,
};
export default function Scene({ name }) {
  return <svg className="scene" viewBox="0 0 200 116" aria-hidden="true">{S[name]}</svg>;
}
