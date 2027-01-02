import { useMemo } from "react";
import { last7Days, todayStr } from "../../utils/helpers.js";
import { hourName, partsOf, startOf } from "../../utils/dayScale.js";
import { span } from "../../utils/report.js";

const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
const place = (a, b, from) => { const all = 24 - from, l = Math.max(0, ((a - from) / all) * 100); return { left: `${l}%`, width: `${Math.max(.5, Math.min(100, ((b - from) / all) * 100) - l)}%` }; };

function Marks({ from, half = true }) {
  const n = (24 - from) * (half ? 2 : 1);
  return <svg viewBox={`0 0 ${n} 10`} preserveAspectRatio="none" aria-hidden="true">{Array.from({ length: n + 1 }, (_, i) => { const h = from + i / (half ? 2 : 1); return <path key={i} d={`M${i} 0V${h % 3 === 0 ? 9 : h % 1 === 0 ? 5.5 : 3}`} vectorEffect="non-scaling-stroke" />; })}</svg>;
}
function Hours({ from }) {
  const list = []; for (let h = Math.ceil(from / 3) * 3; h < 24; h += 3) list.push(h);
  return <span className="ds-hours" translate="no" aria-hidden="true">{list.map((h) => <b key={h} style={{ left: `${((h - from) / (24 - from)) * 100}%` }}>{hourName(h)}</b>)}</span>;
}

/** Today on the clock. The day so far is shaded, studied time is inked in, the needle is now. live: minutes of the round that is running. */
export function DayScale({ log, live = 0 }) {
  const day = todayStr(), now = nowHour(), parts = useMemo(() => partsOf(log, day), [log, day]), all = live > 0 ? [...parts, { from: Math.max(0, now - live / 60), to: now }] : parts, from = Math.min(startOf([all]), Math.floor(now));
  const secs = all.reduce((n, p) => n + (p.to - p.from) * 3600, 0);
  return (
    <div className="day-scale" role="img" aria-label={`Today: ${span(secs)}`}>
      <div className="ds-body"><u style={place(from, now, from)} />{all.map((p, i) => <i key={i} style={place(p.from, p.to, from)} />)}<Marks from={from} /><s style={{ left: place(now, now, from).left }} /></div>
      <Hours from={from} />
    </div>
  );
}

/** Seven days, one scale under the other, so the same hour stands in the same place. */
export function WeekScale({ log }) {
  const days = useMemo(() => last7Days().map((d) => ({ ...d, parts: partsOf(log, d.str), secs: log.filter((e) => e.date === d.str).reduce((a, e) => a + (e.secs || 0), 0) })), [log]);
  const from = startOf(days.map((d) => d.parts)), today = todayStr();
  return (
    <div className="week-scale">
      {days.map((d) => (
        <div key={d.str} className={d.str === today ? "today" : ""} role="img" aria-label={`${d.label}: ${span(d.secs)}`}>
          <small>{d.label}</small>
          <div className="ds-body">{d.parts.map((p, i) => <i key={i} style={place(p.from, p.to, from)} />)}<Marks from={from} half={false} />{d.str === today && nowHour() >= from && <s style={{ left: place(nowHour(), nowHour(), from).left }} />}</div>
          <strong>{d.secs ? span(d.secs) : ""}</strong>
        </div>
      ))}
      <div className="ws-foot" aria-hidden="true"><small /><Hours from={from} /><strong /></div>
    </div>
  );
}

/** All sessions together: how much was studied in each hour of the day. */
export function HoursScale({ hours }) {
  const first = hours.findIndex((v) => v > 0), from = Math.max(0, Math.min(5, first < 0 ? 5 : first)), max = Math.max(1, ...hours);
  return (
    <div className="day-scale hours-scale" role="img" aria-label="Hours of the day">
      <div className="hs-bars">{hours.map((v, h) => h >= from && v > 0 && <i key={h} title={`${hourName(h)}: ${span(v)}`} style={{ ...place(h, h + 1, from), height: `${Math.max(4, (v / max) * 100)}%` }} />)}</div>
      <div className="ds-body"><Marks from={from} /></div><Hours from={from} />
    </div>
  );
}
