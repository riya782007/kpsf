import clsx from "clsx";

/**
 * Circular score indicator (0–100). Pure SVG — no chart library needed.
 */
export function ScoreRing({
  score,
  size = 96,
  label,
}: {
  score: number;
  size?: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const stroke = size >= 80 ? 8 : 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  const tone =
    clamped >= 75
      ? "text-emerald-600"
      : clamped >= 50
        ? "text-gold-500"
        : "text-red-500";

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            className="stroke-navy-100"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className={clsx("transition-all duration-700", tone)}
            stroke="currentColor"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className={clsx(
              "font-display font-semibold text-navy-900",
              size >= 80 ? "text-2xl" : "text-lg"
            )}
          >
            {clamped}
          </span>
        </div>
      </div>
      {label && (
        <span className="text-center text-xs font-medium text-navy-500">
          {label}
        </span>
      )}
    </div>
  );
}
