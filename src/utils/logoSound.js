// The sound of the logo: soft wooden notes, one for each time something touches the ground in the animation.
// The times belong to the movement in styles/desk.css (mRise, aLand, lineDraw); change both together.
// at (seconds), note (Hz), loudness, how long it rings
export const NOTES = [
  [0.5,   196.0, 0.6, 0.45],     // M is up            G3
  [0.845, 293.66, 0.85, 0.5],    // A lands on it      D4
  [1.62,  493.88, 0.5, 0.9],     // the line is there, the name comes: B4 + D5 + G5
  [1.65,  587.33, 0.45, 1.0],
  [1.685, 783.99, 0.32, 1.1],
];
// the line is drawn: a soft stroke of a pen on paper
export const PAGE = [1.12, 0.48];
const KEY = "ark:logo-sound";
export const logoSoundOn = () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return false; } };
export const setLogoSound = (on) => { try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* private window */ } };

/** Puts the notes on the clock of `ac`. `late`: how much of the animation has already passed; those notes are left out. */
export function schedule(ac, late = 0, level = 0.28) {
  const out = ac.createGain(), warm = ac.createBiquadFilter();
  out.gain.value = level; warm.type = "lowpass"; warm.frequency.value = 3200;
  warm.connect(out); out.connect(ac.destination);
  const start = ac.currentTime;
  const tone = (t, hz, loud, ring) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud, t + 0.006);          // no click at the start
    g.gain.exponentialRampToValueAtTime(0.0001, t + ring);
    o.connect(g); g.connect(warm); o.start(t); o.stop(t + ring + 0.02);
  };
  for (const [at, hz, loud, ring] of NOTES) {
    if (at < late) continue;
    const t = start + at - late;
    tone(t, hz, loud, ring);
    tone(t, hz * 3.98, loud * 0.16, ring * 0.22);                  // the knock of the mallet
    tone(t, hz * 2, loud * 0.1, ring * 0.6);
  }
  if (PAGE[0] >= late && ac.createBuffer) {
    const [at, dur] = PAGE, n = Math.round(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n) ** 2;
    const src = ac.createBufferSource(), band = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf; band.type = "bandpass"; band.Q.value = 0.8; g.gain.value = 0.3;
    band.frequency.setValueAtTime(1500, start + at - late); band.frequency.exponentialRampToValueAtTime(3400, start + at - late + dur);
    src.connect(band); band.connect(g); g.connect(out); src.start(start + at - late);
  }
  return out;
}

/** Plays along with the animation where the browser allows sound without a tap (the installed app); otherwise silent. */
export function playLogoSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !logoSoundOn() || document.visibilityState !== "visible") return () => {};
  const began = performance.now();
  let ac, out, over = false;
  try { ac = new AC(); } catch { return () => {}; }
  const go = () => { if (!over && !out && ac.state === "running") out = schedule(ac, (performance.now() - began) / 1000); };
  ac.onstatechange = go; go(); ac.resume?.().then(go, () => {});
  const close = () => ac.close?.().catch(() => {});
  return (fast) => {
    if (over) return; over = true;
    if (!out) return close();
    if (fast) out.gain.setTargetAtTime(0, ac.currentTime, 0.03);   // skipped by a tap
    setTimeout(close, fast ? 200 : 900);                            // let the last note ring out
  };
}
