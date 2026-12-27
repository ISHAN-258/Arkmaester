import { useMemo } from "react";
import { toDateStr } from "../../utils/helpers.js";
import { useApp } from "../../context/AppContext.jsx";

const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

/** The month, day by day. Finished sessions mark a day; a tap marks one by hand. */
export default function StreakCalendar() {
  const { studiedDays, toggleDay } = useApp();
  const today = new Date();
  const dom   = today.getDate();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth()+1, 0).getDate();
  const firstDow = new Date(today.getFullYear(), today.getMonth(), 1).getDay();

  const dateOf = (d) => toDateStr(new Date(today.getFullYear(), today.getMonth(), d));
  const inMonth = Array.from({ length: daysInMonth }, (_, i) => studiedDays.has(dateOf(i + 1))).filter(Boolean).length;

  const cells = useMemo(() => {
    const arr = [];
    for (let i = 0; i < firstDow; i++) arr.push({ pad:true, n:i });
    for (let d = 1; d <= daysInMonth; d++) arr.push({ d });
    return arr;
  }, [firstDow, daysInMonth]);

  return (
    <div className="cc2">
      <h3>
        {today.toLocaleString("default",{month:"long"})} {today.getFullYear()}
        <span style={{ fontFamily:"var(--mono)", fontSize:".78rem", color:"var(--cyan)", marginLeft:".6rem" }}>
          {inMonth} day{inMonth!==1?"s":""} studied
        </span>
      </h3>

      <div style={{ display:"grid", gridTemplateColumns:"repeat(7, 1fr)", gap:".3rem" }}>
        {DAYS.map((d) => <div key={d} className="wdl">{d}</div>)}
        {cells.map((c, i) => {
          if (c.pad) return <div key={`p${i}`} />;
          const isToday   = c.d === dom;
          const isStudied = studiedDays.has(dateOf(c.d));
          const isPast    = c.d < dom;
          return (
            <div
              key={c.d}
              className={`wc${isToday?" today":""}${isStudied?" studied":""}${isPast&&!isStudied?" past":""}`}
              onClick={() => toggleDay(dateOf(c.d))}
              title={`${c.d} ${isStudied?"✓":""}`}
            >
              {c.d}
            </div>
          );
        })}
      </div>
    </div>
  );
}
