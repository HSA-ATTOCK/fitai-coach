/** The app icon's drawing. Keep in step with scripts/make-icons.mjs. */
export function AppMark({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex items-center justify-center bg-gradient-to-br from-[#dcfc7a] to-[#9be22d] text-[#0b0f0a] ${className}`}
    >
      <svg viewBox="56 96 400 320" className="w-4/5">
        <g fill="currentColor">
          <rect x="76" y="190" width="40" height="132" rx="20" />
          <rect x="128" y="148" width="46" height="216" rx="23" />
          <rect x="338" y="148" width="46" height="216" rx="23" />
          <rect x="396" y="190" width="40" height="132" rx="20" />
        </g>
        <path
          d="M174 256h22l28-74 38 150 32-76h44"
          fill="none"
          stroke="currentColor"
          strokeWidth="30"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
