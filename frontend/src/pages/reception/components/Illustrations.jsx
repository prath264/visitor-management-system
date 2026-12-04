/* Placeholder illustrations drawn in SVG so nothing loads from the internet. Swap for real Acme photography later. */

export function Skyline({ className }) {
  return (
    <svg viewBox="0 0 400 100" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <g fill="currentColor" className="text-muted-foreground/25">
        <rect x="10" y="55" width="22" height="45" />
        <path d="M40 100V60h10l5-12 5 12h10v40z" />
        <path d="M78 100V50a16 16 0 0 1 32 0v50z" />
        <rect x="88" y="34" width="12" height="12" rx="6" />
        <rect x="118" y="62" width="16" height="38" />
        <rect x="140" y="40" width="14" height="60" />
        <rect x="160" y="52" width="20" height="48" />
        <path d="M190 100V70l10-25 10 25v30z" />
        <rect x="218" y="30" width="16" height="70" />
        <rect x="240" y="20" width="12" height="80" />
        <rect x="258" y="45" width="22" height="55" />
        <rect x="288" y="15" width="14" height="85" />
        <rect x="308" y="38" width="18" height="62" />
        <rect x="332" y="58" width="24" height="42" />
        <rect x="362" y="28" width="14" height="72" />
        <rect x="380" y="50" width="20" height="50" />
      </g>
      <path d="M0 88c60-14 120 10 200-2s140-14 200 0v14H0z" className="fill-primary/40" />
      <path d="M0 94c80-10 140 6 210-2s130-8 190 0v8H0z" className="fill-primary" />
    </svg>
  )
}

export function MetroScene({ className }) {
  return (
    <svg viewBox="0 0 600 300" preserveAspectRatio="xMaxYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cc6e6" />
          <stop offset="1" stopColor="#e3f2f7" />
        </linearGradient>
        <linearGradient id="train" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f8fa" />
          <stop offset="1" stopColor="#c9d6dc" />
        </linearGradient>
      </defs>
      <rect width="600" height="300" fill="url(#sky)" />
      <g fill="#9fb8c4">
        <rect x="360" y="120" width="18" height="80" /><rect x="384" y="95" width="14" height="105" />
        <rect x="404" y="130" width="22" height="70" /><rect x="432" y="80" width="16" height="120" />
        <rect x="454" y="110" width="20" height="90" /><rect x="480" y="70" width="14" height="130" />
        <rect x="500" y="105" width="24" height="95" /><rect x="530" y="90" width="16" height="110" />
        <rect x="552" y="125" width="22" height="75" /><rect x="578" y="100" width="22" height="100" />
      </g>
      <path d="M0 230c120-20 240-10 360-25s180-5 240 0v95H0z" fill="#3f8f5a" />
      <path d="M0 250c140-12 300 0 600-20v70H0z" fill="#2f7448" />
      {/* viaduct */}
      <path d="M40 205 600 150v14L40 219z" fill="#d7dde0" />
      <path d="M40 219 600 164v6L40 225z" fill="#a9b3b8" />
      {[110, 250, 390, 530].map((x) => (
        <rect key={x} x={x} y={205 - (x - 40) * 0.098} width="16" height={110} fill="#c3cbcf" />
      ))}
      {/* train */}
      <g>
        <path d="M120 150 520 112l18 6c8 3 10 10 10 16l-2 20-426 40z" fill="url(#train)" stroke="#8aa1ab" />
        <path d="M120 182 546 142l-1 10-425 40z" fill="#059db2" />
        <path d="M120 176 547 136l-1 4-426 40z" fill="#5cc8d6" />
        {Array.from({ length: 12 }).map((_, i) => (
          <rect
            key={i}
            x={140 + i * 32}
            y={150 - i * 3.05}
            width="22"
            height="18"
            rx="3"
            transform={`skewY(-5.4)`}
            fill="#1d3b4a"
            opacity="0.85"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          />
        ))}
        <path d="M520 112l18 6c8 3 10 10 10 16l-2 6-26 2z" fill="#1d3b4a" />
      </g>
    </svg>
  )
}
