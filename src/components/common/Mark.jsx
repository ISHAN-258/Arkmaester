/** The ARKMaester mark: an open marigold A whose crossbar is a page being turned, and behind it an M
    whose top is an open book and whose last leg turns like a page.
    With `play`, the A drops in, the M comes rolling from the side and bumps into it, and the bump turns the page
    (the movement is in styles/desk.css; each group carries one part of it: along, up, turn, squash). */
export default function Mark({ size = 28, className = "", play = false }) {
  return (
    <svg viewBox="0 10 113 80" width={size} height={Math.round(size * 0.71)} className={`mark ${play ? "play" : ""} ${className}`} aria-hidden="true">
      <g className="a-drop"><g className="a-lean" fill="var(--mark)"><path d="M0 88.5 29 11 58 88.5H46L29 43.07 12 88.5Z" /><g className="a-page"><path d="M12 88.5 21.17 64C26.2 60.4 32.7 61 35.7 68 27.7 64 16.5 71 12 88.5Z" /></g></g></g>
      <g className="m-along"><g className="m-up"><g className="m-squash"><g className="m-turn"><path fill="var(--text)" d="M37.5 11C58 12 70 23 75 43 80 23 90 12 105 11V64Q105 79 113 88.500H95Q88 80 88 66V50C84 54 78 62 75 72 73 65 70 59 66.5 55V88.5Z" /></g></g></g></g>
    </svg>
  );
}
