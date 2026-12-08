// Hand-drawn SVG popcorn art for the Movies & TV page.

export function PopcornBucket({ className, size = 120 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 120 140" width={size} height={size * (140 / 120)} className={className} aria-hidden="true">
      <defs>
        <clipPath id="pc-bucket">
          <path d="M18 52 L102 52 L90 134 Q60 140 30 134 Z" />
        </clipPath>
        <radialGradient id="pc-kernel" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="70%" stopColor="#ffe7a3" />
          <stop offset="100%" stopColor="#f5c84c" />
        </radialGradient>
      </defs>
      {/* Popcorn heap */}
      {[
        [30, 46, 13], [48, 38, 15], [68, 36, 15], [86, 44, 13], [40, 26, 12], [60, 20, 13],
        [78, 26, 12], [24, 54, 9], [96, 54, 9], [52, 48, 12], [72, 50, 12], [62, 8, 9], [44, 12, 8], [84, 12, 7],
      ].map(([cx, cy, r], i) => (
        <g key={i}>
          <circle cx={cx} cy={cy} r={r} fill="url(#pc-kernel)" stroke="#e0a92e" strokeWidth="1" />
          <circle cx={cx - r * 0.35} cy={cy - r * 0.35} r={r * 0.25} fill="#fffdf7" opacity="0.85" />
        </g>
      ))}
      {/* Striped bucket */}
      <g clipPath="url(#pc-bucket)">
        <rect x="0" y="50" width="120" height="90" fill="#fff8ec" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${14 + i * 21} 50 L${26 + i * 21} 50 L${30 + i * 15} 140 L${18 + i * 15} 140 Z`}
            transform={`translate(${-6 + i * 2} 0)`} fill="#d7263d" />
        ))}
      </g>
      <path d="M14 50 L106 50 L104 60 L16 60 Z" fill="#b8172c" />
      <path d="M18 52 L102 52 L90 134 Q60 140 30 134 Z" fill="none" stroke="#7d0f1d" strokeWidth="2" />
      <rect x="44" y="78" width="32" height="18" rx="3" fill="#160c0a" stroke="#f5c84c" strokeWidth="1.5" />
      <text x="60" y="91" textAnchor="middle" fontSize="10" fontWeight="700" fill="#f5c84c" fontFamily="Georgia, serif">POP</text>
    </svg>
  );
}

export function Kernel({ size = 18, className, style }: { size?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} style={style} aria-hidden="true">
      <g fill="#ffe7a3" stroke="#e0a92e" strokeWidth="0.8">
        <circle cx="9" cy="10" r="5" />
        <circle cx="15" cy="9" r="5" />
        <circle cx="12" cy="15" r="5.5" />
      </g>
      <circle cx="10" cy="8" r="1.6" fill="#fffdf7" />
    </svg>
  );
}
