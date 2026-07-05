import clsx from "clsx";
import type { RiskSeverity } from "@/lib/types";

const STYLES: Record<RiskSeverity, string> = {
  high: "bg-red-50 text-red-700 ring-red-600/20",
  medium: "bg-gold-50 text-gold-700 ring-gold-600/20",
  low: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
};

export function RiskBadge({ severity }: { severity: RiskSeverity }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset",
        STYLES[severity]
      )}
    >
      {severity}
    </span>
  );
}
