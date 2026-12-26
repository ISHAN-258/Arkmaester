/** The ARKMaester mark: A and M drawn with one folded ribbon. The brick stroke is the leg both letters share. */
export default function Mark({ size = 28, className = "" }) {
  return (
    <svg viewBox="0 0 100 86" width={size} height={size * 0.86} className={`mark ${className}`} aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="18">
      <path className="m-last" pathLength="1" d="M70.500 11.500 90 74.500" stroke="var(--text)" />
      <path className="m-a" pathLength="1" d="M10 74.500 30 11.500 50 74.500" stroke="#f4b12e" />
      <path className="m-bar" pathLength="1" d="M20 55.500H41" stroke="#f4b12e" strokeWidth="9.500" strokeLinecap="butt" />
      <path className="m-share" pathLength="1" d="M50 74.500 70.500 11.500" stroke="#e4674f" />
    </svg>
  );
}
