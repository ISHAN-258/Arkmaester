/** The ARKMaester mark: a marigold A and behind it an M whose top is an open book
    and whose last leg turns like a page.
    With `play`, the A drops in and the M comes rolling from the side, bumps into it and pops into place
    (the movement is in styles/desk.css; each group carries one part of it: along, up, turn, squash). */
export default function Mark({ size = 28, className = "", play = false }) {
  return (
    <svg viewBox="0 10 113 80" width={size} height={Math.round(size * 0.71)} className={`mark ${play ? "play" : ""} ${className}`} aria-hidden="true">
      <g className="a-drop"><g className="a-lean"><path fill="var(--mark)" d="M0 88.500 29 11 58 88.500H41.500A12.500 12.500 0 0 0 16.500 88.500Z" /></g></g>
      <g className="m-along"><g className="m-up"><g className="m-squash"><g className="m-turn"><path fill="var(--text)" d="M37.5 11C58 12 70 23 75 43 80 23 90 12 105 11V64Q105 79 113 88.500H95Q88 80 88 66V50C84 54 78 62 75 72 73 65 70 59 66.5 55V88.5Z" /></g></g></g></g>
    </svg>
  );
}
