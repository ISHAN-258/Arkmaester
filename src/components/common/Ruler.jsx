/**
 * A school ruler as the progress bar: time done is inked along it. Used for the day's goal, a round and the week.
 * max: how long the ruler is (hours or minutes). big: a number at every so many. small: marks between two whole numbers.
 */
export default function Ruler({ value, max, big = 1, small = 1, label, tone = "" }) {
  const n = Math.max(1, Math.round(max)), pct = Math.max(0, Math.min(100, (value / n) * 100)), marks = [];
  for (let i = 0; i <= n * small; i++) marks.push(i);
  const numbers = Array.from({ length: Math.floor(n / big) + 1 }, (_, i) => i * big);
  return (
    <div className={`ruler ${tone}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${pct}%` }} />
      <svg viewBox={`0 0 ${n * small} 10`} preserveAspectRatio="none" aria-hidden="true">{marks.map((m) => <path key={m} d={`M${m} 0V${m % (big * small) === 0 ? 7 : m % small === 0 ? 4.5 : 3}`} vectorEffect="non-scaling-stroke" />)}</svg>
      <span aria-hidden="true">{numbers.map((x) => <b key={x} style={{ left: `${(x / n) * 100}%` }}>{x}</b>)}</span>
    </div>
  );
}
