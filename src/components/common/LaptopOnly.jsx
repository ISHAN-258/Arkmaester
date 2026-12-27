import { useState } from "react";
const LIST = [
  ["Focus tracker with the camera", "Tells you when you slouch or look away. The video never leaves the laptop."],
  ["Laptop and phone together", "The timer runs on the laptop, the phone lies on the table and is noticed when you pick it up."],
  ["Keyboard shortcuts", "Space starts and stops the timer, 1 to 7 open the pages."],
];
/** What only works on a laptop, said plainly, with a way to get the link over there. */
export default function LaptopOnly({ share = false }) {
  const [msg, setMsg] = useState("");
  const url = window.location.origin;
  const send = async () => {
    try { if (navigator.share) await navigator.share({ title: "ARKMaester", url }); else { await navigator.clipboard.writeText(url); setMsg("Link copied"); } }
    catch (e) { if (e.name !== "AbortError") setMsg("Could not copy. Type the address above."); }
  };
  return (
    <div className="laptop-list">
      <h3>Only on a laptop</h3>
      <p className="suite-muted">These do not show on a phone. Open <b translate="no">{window.location.host}</b> on your laptop and log in with the same account.</p>
      <ul>{LIST.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ul>
      {share && <button className="btn-o" onClick={send}>{msg || "Send the link to my laptop"}</button>}
    </div>
  );
}
