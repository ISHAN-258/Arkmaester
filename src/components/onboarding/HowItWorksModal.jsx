import Icon from "../common/Icon.jsx";
import LaptopOnly from "../common/LaptopOnly.jsx";
const FLOW = [
  ["mic", "Say your day", "Open Planner and speak. The tasks are written down for you."],
  ["planner", "See what comes first", "The most important task is on top. Change it if you disagree."],
  ["timer", "Work in rounds", "25 minutes of work, 5 minutes of rest. Pick your subject before you start."],
  ["tracker", "Keep the phone away", "Open Timer, then Phone down, and put the phone on the table. It notices when you pick it up. On a laptop, the camera notices slouching."],
  ["revise", "Revise before you forget", "Flashcards are in Study AI. They come back just when you are about to forget them."],
  ["report", "Look at your week", "Open Progress. Every round stands on the scale, at the hour you studied."],
];
export default function HowItWorksModal({ onClose, onGuide }) {
  return (
    <div className="modal-bg" style={{ zIndex: 650 }}>
      <div className="modal how" role="dialog" aria-modal="true" aria-labelledby="how-title">
        <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        <h4 id="how-title">How a day here goes</h4>
        <ol>{FLOW.map(([icon, title, text]) => <li key={icon}><Icon name={icon} size={22} /><div><b>{title}</b><span>{text}</span></div></li>)}</ol>
        <LaptopOnly />
        <div className="how-acts"><button className="btn-p" onClick={onClose}>Got it</button>{onGuide && <button className="btn-o" onClick={onGuide}>Show me where things are</button>}</div>
      </div>
    </div>
  );
}
