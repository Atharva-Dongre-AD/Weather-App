export function AtmosMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="#D5FA52" />
      <circle cx="18" cy="18" r="11" stroke="#111518" strokeWidth="1.6" strokeOpacity="0.85" />
      <ellipse
        cx="18"
        cy="18"
        rx="13.5"
        ry="4.5"
        transform="rotate(-18 18 18)"
        stroke="#111518"
        strokeWidth="1.4"
      />
      <circle cx="18" cy="18" r="4.5" fill="#111518" />
    </svg>
  );
}
