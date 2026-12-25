/** The ARKMaester mark: an A that is also the nib of a fountain pen. Takes the text colour. */
export default function Mark({ size = 28, className = "" }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d="M24 2.5C26.6 13 33 21.8 41 31l-5 14.5h-8.2l2.6-10.3H17.6l2.6 10.3H12L7 31C15 21.8 21.4 13 24 2.5Zm-.9 10.8v8a4 4 0 1 0 1.8 0v-8Z" />
    </svg>
  );
}
