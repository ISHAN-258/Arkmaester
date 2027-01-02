/** The ARKMaester mark: a marigold A standing on an M, like one peak on another, and a line that rises across both.
    With `play`, the M comes up, the A lands on it, and the line is drawn from left to right
    (the movement is in styles/desk.css: mRise, aLand, mTake, lineDraw). The shapes come with the gap around the line cut out. */
const A = "M25.3 49.5 28.1 47.3 34.0 43.6 40.0 40.2 44.8 37.7 55.9 20.6 62.9 30.5 67.5 29.2 73.1 27.8 55.9 1.9Z";
const M = "M3.7 81.5 7.8 80.1 13.1 78.6 19.6 77.2 26.7 75.9 27.6 75.6 28.5 75.1 29.4 74.2 30.1 73.3 43.5 52.3 61.7 70.3 80.4 51.7 80.4 65.7 87.1 76.1 87.7 76.8 88.5 77.5 89.6 77.9 95.2 78.6 100.4 79.7 105.5 81.1 110.6 82.9 81.3 37.1 61.7 54.5 50.8 44.0 46.0 46.0 42.0 48.1 36.6 51.3 30.8 55.3 26.1 58.8 21.6 62.6 17.4 66.5 13.3 70.7Z";
const LINE = "M8.9 70.0 8.7 70.6 9.0 71.0 9.5 71.2 10.0 71.1 13.4 67.5 16.7 64.2 20.2 61.0 23.0 58.7 26.7 55.7 29.6 53.6 32.8 51.3 36.8 48.7 42.3 45.4 49.4 41.8 55.2 39.3 61.1 37.0 65.7 35.5 68.5 34.7 72.7 33.6 76.9 32.7 83.8 31.5 87.8 31.0 91.8 30.6 98.4 30.4 101.8 30.8 104.8 31.4 107.2 32.2 109.1 33.3 110.2 34.2 111.1 35.3 111.6 36.2 112.1 36.5 112.7 36.3 113.0 35.8 112.9 35.0 112.6 33.9 112.1 32.7 111.0 31.3 109.5 30.2 107.6 29.2 105.3 28.4 102.7 27.8 99.6 27.4 97.1 27.3 93.1 27.4 87.7 27.7 83.5 28.1 79.4 28.8 75.2 29.5 69.5 30.8 65.2 32.0 60.6 33.5 52.9 36.4 48.4 38.4 43.9 40.5 36.6 44.5 29.3 49.1 26.6 51.1 24.0 53.3 21.4 55.7 18.8 58.2 13.8 63.8Z";
export default function Mark({ size = 28, className = "", play = false }) {
  return (
    <svg viewBox="0 0 113 84" width={size} height={Math.round(size * 0.743)} className={`mark ${play ? "play" : ""} ${className}`} aria-hidden="true">
      <g className="m-rise"><g className="m-take"><path fill="var(--text)" d={M} /></g></g>
      <g className="a-land"><path fill="var(--mark)" d={A} /></g>
      <path className="up-line" fill="var(--mark)" d={LINE} />
    </svg>
  );
}
