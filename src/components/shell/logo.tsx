export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="MailLM">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--ai-from)" />
          <stop offset="0.55" stopColor="var(--ai-via)" />
          <stop offset="1" stopColor="var(--ai-to)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#logo-g)" />
      <path d="M8 11.5 16 17l8-5.5" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="7.5" y="9.5" width="17" height="13" rx="3" fill="none" stroke="white" strokeWidth="2" />
      <path d="M23.5 5.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="white" />
    </svg>
  )
}
