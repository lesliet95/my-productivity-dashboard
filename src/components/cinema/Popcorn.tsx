// Fine line-art ornaments for the Movies & TV page.

/** Monoline popcorn box in the art-deco style. */
export function PopcornLine({ size = 56, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 72" width={size} height={size * (72 / 64)} className={className} aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
      {/* kernels */}
      <path d="M17 26c-3-1-4-5-1-7 0-4 5-5 7-2 2-4 8-3 8 1 3-3 8-1 7 3 4-1 7 3 4 6" />
      <path d="M24 16c0-4 5-6 8-3 2-4 8-3 8 2 4 0 6 4 3 7" />
      <path d="M30 9c1-3 5-3 6 0" />
      {/* box */}
      <path d="M14 26h36l-5 40H19z" />
      <path d="M14 26l2 4h32l2-4" />
      {/* deco stripes */}
      <path d="M24 30l2 36M32 30v36M40 30l-2 36" opacity="0.7" />
    </svg>
  );
}

/** Art-deco sunburst used behind the title. */
export function Sunburst({ className }: { className?: string }) {
  const rays = Array.from({ length: 25 }, (_, i) => -90 + (i * 180) / 24);
  return (
    <svg viewBox="0 0 400 200" className={className} aria-hidden="true" preserveAspectRatio="xMidYMax meet">
      <g stroke="currentColor" strokeWidth="0.6">
        {rays.map((deg) => {
          const r = (deg * Math.PI) / 180;
          return <line key={deg} x1={200 + Math.sin(r) * 40} y1={200 - Math.cos(r) * 40} x2={200 + Math.sin(r) * 220} y2={200 - Math.cos(r) * 220} />;
        })}
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="0.6">
        <path d="M120 200a80 80 0 0 1 160 0" />
        <path d="M150 200a50 50 0 0 1 100 0" />
      </g>
    </svg>
  );
}

/** Small diamond ornament for dividers. */
export function Diamond({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 10" width="8" height="8" className={className} aria-hidden="true">
      <path d="M5 0L10 5L5 10L0 5Z" fill="currentColor" />
    </svg>
  );
}
