/** The ARKMaester mark: a marigold A and an M whose top is an open book.
    With `play`, the A drops in and the M comes rolling from the side, bumps into it and pops into place
    (the movement is in styles/desk.css; each group carries one part of it: along, up, turn, squash). */
export default function Mark({ size = 28, className = "", play = false }) {
  return (
    <svg viewBox="3 10 108 80" width={size} height={Math.round(size * 0.74)} className={`mark ${play ? "play" : ""} ${className}`} aria-hidden="true">
      <g className="a-drop"><g className="a-lean"><path fill="var(--mark)" d="M4 88.500 25.500 15.500Q27 11 31 11T36.500 15.500L58 88.500H43.500Q42.500 74 31 74T18.500 88.500Z" /></g></g>
      <g className="m-along"><g className="m-up"><g className="m-squash"><g className="m-turn"><path fill="var(--text)" d="M62 11Q80 14 86 41 92 14 110 11V88.500H95V48Q90 54 86 70 82 54 77 48V88.500H62Z" /></g></g></g></g>
    </svg>
  );
}
