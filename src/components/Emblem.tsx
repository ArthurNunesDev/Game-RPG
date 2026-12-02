interface EmblemProps {
  readonly size?: number;
  readonly className?: string;
  /** Anima o anel externo (telas de carregamento). */
  readonly spinning?: boolean;
}

/** Brasão do jogo: losango com espada sobre anel rúnico. */
export function Emblem({ size = 64, className = "", spinning = false }: EmblemProps) {
  return (
    <svg
      className={`emblem ${spinning ? "emblem-spinning" : ""} ${className}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <g className="emblem-ring">
        <circle cx="32" cy="32" r="29" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1" />
        <circle cx="32" cy="32" r="26" stroke="currentColor" strokeOpacity="0.6" strokeWidth="0.75" strokeDasharray="2 4" />
        {[0, 90, 180, 270].map((angle) => (
          <path
            key={angle}
            d="M32 1.5 L34 5 L32 8.5 L30 5 Z"
            fill="currentColor"
            transform={`rotate(${angle} 32 32)`}
          />
        ))}
      </g>
      <path d="M32 12 L48 32 L32 52 L16 32 Z" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.08" />
      <path d="M32 17 L32 42" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M26 38 L38 38" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 42 L32 47" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="32" cy="48.5" r="1.6" fill="currentColor" />
    </svg>
  );
}
