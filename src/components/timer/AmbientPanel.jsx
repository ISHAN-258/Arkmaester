import { useAmbientSound, SOUNDS } from "../../hooks/useAmbientSound.js";

/** Background sound: one choice, and the volume while it plays. */
export default function AmbientPanel() {
  const { active, volume, play, setVolume } = useAmbientSound();
  return (
    <section className="sound-row">
      <h4>Background sound</h4>
      <div>{Object.entries(SOUNDS).map(([id, { label }]) => <button key={id} className={`mb${active === id ? " active" : ""}`} aria-pressed={active === id} onClick={() => play(id)}>{label}</button>)}</div>
      {active !== "off" && <input type="range" min="0" max="1" step="0.05" value={volume} aria-label="Volume" onChange={(e) => setVolume(+e.target.value)} className="volume-slider" />}
    </section>
  );
}
