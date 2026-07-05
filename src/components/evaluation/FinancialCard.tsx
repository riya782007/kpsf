import { Calculator } from "lucide-react";
import type { FinancialMetrics } from "@/lib/types";
import clsx from "clsx";

/**
 * Deterministic financial metrics panel. Everything here was computed in
 * backend code from verbatim document figures — the badge says so.
 */
export function FinancialCard({ metrics }: { metrics: FinancialMetrics | null }) {
  if (!metrics) return null;

  const inr = (v: number | null) =>
    v == null
      ? "—"
      : "₹" +
        (v >= 1e7
          ? `${(v / 1e7).toFixed(2)} Cr`
          : v >= 1e5
            ? `${(v / 1e5).toFixed(2)} L`
            : v.toLocaleString("en-IN"));

  const pct = (v: number | null) =>
    v == null ? "—" : `${(v * 100).toFixed(1)}%`;

  const rows: {
    label: string;
    value: string;
    warn?: boolean;
  }[] = [
    { label: "Total income", value: inr(metrics.total_income) },
    { label: "Total expenditure", value: inr(metrics.total_expenditure) },
    { label: "Total budget", value: inr(metrics.total_budget) },
    { label: "Requested grant", value: inr(metrics.requested_grant_amount) },
    {
      label: "Grant dependency",
      value: pct(metrics.grant_dependency_ratio),
      warn:
        metrics.grant_dependency_ratio != null &&
        metrics.grant_dependency_ratio > 0.5,
    },
    {
      label: "Funding concentration",
      value: pct(metrics.funding_concentration),
      warn:
        metrics.funding_concentration != null &&
        metrics.funding_concentration > 0.5,
    },
    {
      label: "Runway",
      value:
        metrics.months_of_runway == null
          ? "—"
          : `${metrics.months_of_runway} months`,
      warn:
        metrics.months_of_runway != null && metrics.months_of_runway < 3,
    },
    {
      label: "Surplus ratio",
      value: pct(metrics.surplus_ratio),
      warn: metrics.surplus_ratio != null && metrics.surplus_ratio < 0,
    },
  ];

  return (
    <section className="card px-6 py-6">
      <div className="mb-1 flex items-center gap-2">
        <Calculator className="h-4 w-4 text-gold-600" />
        <h2 className="font-display text-lg font-semibold text-navy-900">
          Financial Checks
        </h2>
      </div>
      <p className="mb-4 text-xs text-navy-400">
        Computed deterministically from document figures
        {metrics.fiscal_year && metrics.fiscal_year !== "unknown"
          ? ` · FY ${metrics.fiscal_year}`
          : ""}{" "}
        — not AI-generated.
      </p>
      <dl className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-3">
            <dt className="text-sm text-navy-500">{r.label}</dt>
            <dd
              className={clsx(
                "text-sm font-medium tabular-nums",
                r.warn ? "text-red-600" : "text-navy-900"
              )}
            >
              {r.value}
              {r.warn && " ⚠"}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 border-t border-navy-100 pt-3 text-xs text-navy-400">
        “—” means the figure was not found in the documents. Missing values are
        never estimated.
      </p>
    </section>
  );
}
