import { useAmbientSound, SOUNDS } from "../../hooks/useAmbientSound.js";

/** Background sound: one choice, and the volume while it plays. */
export default function AmbientPanel() {
  const { active, volume, play, setVolume } = useAmbientSound();
  return (
    <section className="sound-row">
      <label>Background sound<select className="ai" value={active} onChange={(e) => play(e.target.value)}>{Object.entries(SOUNDS).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}</select></label>
      {active !== "off" && <input type="range" min="0" max="1" step="0.05" value={volume} aria-label="Volume" onChange={(e) => setVolume(+e.target.value)} className="volume-slider" />}
    </section>
  );
}
