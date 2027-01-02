import { useApp } from "../../context/AppContext.jsx";
import { isOrgAdmin } from "../../utils/auth.js";
import { useMode } from "../../utils/mode.js";
import { FAMILY, parentOf } from "../../utils/nav.js";

/** The title line of a page. The open part is the title; the others stand beside it, paler, and open with a click. */
export function TitleTabs({ tabs, on, pick, label = "Show" }) {
  return (
    <div className="title-tabs" role="group" aria-label={label}>
      {tabs.map(([id, name]) => <button key={id} type="button" className={on === id ? "on" : ""} aria-pressed={on === id} onClick={() => { pick(id); window.scrollTo(0, 0); }}>{name}</button>)}
    </div>
  );
}
export default function PageTabs() {
  const { page, setPage } = useApp(), [mode] = useMode(), list = FAMILY[parentOf(page)]?.(mode).filter(([id]) => id !== "rank" || !isOrgAdmin()) || [];
  return <TitleTabs tabs={list} on={page} pick={setPage} />;
}
