// The identity motif: two cells drawing together. It opens the sign-in,
// marks the current step, and blooms on the success screen.
export function Cells({ size = 120, className, merged = false }: { size?: number; className?: string; merged?: boolean }) {
  return (
    <svg
      width={size}
      height={size * 0.72}
      viewBox="0 0 200 144"
      className={`cells${merged ? " cells-merged" : ""}${className ? ` ${className}` : ""}`}
      aria-hidden
    >
      <defs>
        <radialGradient id="cell-a" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="oklch(0.86 0.07 226)" />
          <stop offset="100%" stopColor="oklch(0.6 0.125 234)" />
        </radialGradient>
        <radialGradient id="cell-b" cx="45%" cy="35%" r="70%">
          <stop offset="0%" stopColor="oklch(0.94 0.06 78)" />
          <stop offset="100%" stopColor="oklch(0.74 0.15 48)" />
        </radialGradient>
      </defs>
      <g className="cells-a">
        <circle cx="76" cy="72" r="54" fill="url(#cell-a)" />
        <circle cx="62" cy="56" r="14" fill="oklch(1 0 0 / 0.28)" />
      </g>
      <g className="cells-b">
        <circle cx="128" cy="72" r="44" fill="url(#cell-b)" style={{ mixBlendMode: "multiply" }} />
        <circle cx="118" cy="60" r="10" fill="oklch(1 0 0 / 0.35)" />
      </g>
    </svg>
  );
}
