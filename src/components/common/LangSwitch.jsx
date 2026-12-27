import { setLang, useLang } from "../../i18n/lang.js";
/** The language of the app: English or Hindi. */
export default function LangSwitch({ className = "" }) {
  const lang = useLang();
  return (
    <div className={`seg lang-switch ${className}`} role="group" aria-label="Language">
      {[["en", "English"], ["hi", "हिन्दी"]].map(([id, l]) => <button key={id} type="button" translate="no" lang={id} className={lang === id ? "on" : ""} aria-pressed={lang === id} onClick={() => setLang(id).catch(() => window.alert("Could not load Hindi. Check your internet and try again."))}>{l}</button>)}
    </div>
  );
}
