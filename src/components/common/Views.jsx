import { useState } from "react";
import { TitleTabs } from "./PageTabs.jsx";
/** A page in parts, one at a time, with the parts as its title line. Parts carry data-in="<tab id>". */
export default function Views({ tabs, className = "", children }) {
  const [view, setView] = useState(tabs[0][0]);
  return <div className="views" data-view={view}><TitleTabs tabs={tabs} on={view} pick={setView} /><div className={className}>{children}</div></div>;
}
