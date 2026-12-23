/**
 * Das Zeichen von Erascope: ein Globus in Atlasgrün mit einem Ort darauf. Farben aus den Variablen, damit es auch
 * nachts passt; public/favicon.svg ist dasselbe Zeichen mit festen Farben.
 */
export function Mark({ size, className = '' }: { size: number; className?: string }) {
  return (
    <svg className={`mark ${className}`.trim()} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="var(--accent)" />
      <path
        d="M5 19c5-3.5 17-3.5 22 0M16 2.5c-4.5 4-4.5 23 0 27"
        fill="none"
        stroke="var(--on-dark)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="22" cy="10" r="2.6" fill="var(--mark-dot)" />
    </svg>
  );
}
