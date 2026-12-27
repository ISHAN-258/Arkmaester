import { useState } from "react";
/**
 * A page in parts. On a phone one part shows at a time, with tabs on top, so nobody has to scroll through the whole page.
 * On a laptop there is room: no tabs, everything stands side by side. Parts carry data-in="<tab id>".
 */
export default function Views({ tabs, className = "", children }) {
  const [view, setView] = useState(tabs[0][0]);
  return (
    <div className="views" data-view={view}>
      <div className="view-tabs seg" role="group" aria-label="Show">{tabs.map(([id, label]) => <button key={id} type="button" className={view === id ? "on" : ""} aria-pressed={view === id} onClick={() => { setView(id); window.scrollTo(0, 0); }}>{label}</button>)}</div>
      <div className={className}>{children}</div>
    </div>
  );
}
