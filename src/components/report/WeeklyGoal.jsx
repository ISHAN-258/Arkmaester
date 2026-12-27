import { useState } from "react";
import Icon from "../common/Icon.jsx";
import { useApp } from "../../context/AppContext.jsx";

export default function WeeklyGoal({ hours }) {
  const { weeklyGoalHrs, setWeeklyGoalHrs } = useApp();
  const pct = Math.min(100, Math.round((hours / weeklyGoalHrs) * 100));
  return (
    <div className="week-goal">
      <div><span>Weekly Goal</span><b>{hours}h / {weeklyGoalHrs}h</b><WeeklyGoalEdit weeklyGoalHrs={weeklyGoalHrs} setWeeklyGoalHrs={setWeeklyGoalHrs} /></div>
      <div className="weekly-goal-bar"><div className="weekly-goal-fill" style={{ width: `${pct}%`, background: pct >= 100 ? "var(--green)" : "var(--mark)" }} /></div>
    </div>
  );
}

function WeeklyGoalEdit({ weeklyGoalHrs, setWeeklyGoalHrs }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(weeklyGoalHrs);
  if (editing) return (
    <span style={{ display:"flex", gap:".3rem", alignItems:"center" }}>
      <input
        aria-label="Hours a week" className="goal-input" type="number" min="1" max="168" value={val}
        onChange={(e) => setVal(+e.target.value)}
        onKeyDown={(e) => { if (e.key==="Enter") { setWeeklyGoalHrs(val); setEditing(false); } if(e.key==="Escape") setEditing(false); }}
        autoFocus style={{ width:50 }}
      />
      <span style={{ fontSize:".78rem", color:"var(--muted)" }}>h</span>
      <button className="goal-set-btn" onClick={() => { setWeeklyGoalHrs(val); setEditing(false); }}>Set</button>
    </span>
  );
  return <button className="notes-expand" onClick={() => { setVal(weeklyGoalHrs); setEditing(true); }} aria-label="Change weekly goal"><Icon name="edit" size={14} /></button>;
}
