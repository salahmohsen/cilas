/** laravel.com's square-capped chevron: 16px, it points (and nudges) the way the page reads (`.pub-chevron`). */
export function PubChevron({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden
      className={`pub-chevron ${className}`}
      fill="none"
      height="16"
      viewBox="0 0 16 16"
      width="16"
    >
      <path
        d="M6.66666 10.6663L9.33333 7.99967L6.66666 5.33301"
        stroke="currentColor"
        strokeLinecap="square"
        strokeWidth="1.5"
      />
    </svg>
  )
}
