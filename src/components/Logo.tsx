export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className="logo-mark">
      <rect x="1" y="1" width="46" height="46" rx="13" fill="#BF5738" />
      <rect x="1" y="1" width="46" height="46" rx="13" stroke="#8F3B22" strokeOpacity=".35" strokeWidth="2" />
      <path d="M11.5 15.5c4.1-1.9 8.5-1.6 12.3.8v19.2c-3.8-2.4-8.2-2.7-12.3-.8V15.5Z" fill="#F7EBD5" />
      <path d="M24.2 16.3c3.8-2.4 8.2-2.7 12.3-.8v19.2c-4.1-1.9-8.5-1.6-12.3.8V16.3Z" fill="#F1DCB9" />
      <path d="M24 16.5v19" stroke="#BF5738" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M15.5 21.4c1.7-.4 3.3-.4 4.9.1M15.5 25.2c1.7-.4 3.3-.4 4.9.1M27.7 21.6c1.7-.5 3.4-.4 5 .1M27.7 25.4c1.7-.5 3.4-.4 5 .1" stroke="#BF5738" strokeWidth="1.3" strokeLinecap="round" opacity=".8" />
      <circle cx="35.2" cy="12.8" r="3.1" fill="#E8B75D" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="logo">
      <LogoMark size={compact ? 32 : 38} />
      <div className="logo-type">
        <span className="logo-word">kagaz</span>
        {!compact && <span className="logo-sub">reading room</span>}
      </div>
    </div>
  );
}
