import Link from "next/link";
import { Trophy, AlertTriangle, Flag } from "lucide-react";
import { buildLeaderboard } from "@/lib/data/rank";
import { EmptyState } from "@/components/ui/EmptyState";
import { VECTOR_LABELS, type VectorKey } from "@/lib/types";
import clsx from "clsx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ranking — KPSF" };

export default async function RankPage() {
  const leaderboard = await buildLeaderboard().catch(() => []);

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-8">
        <p className="section-label mb-1">Portfolio Comparison</p>
        <h1 className="font-display text-3xl font-semibold text-navy-900">
          NGO Ranking
        </h1>
        <p className="mt-1 text-sm text-navy-500">
          Evaluated organisations ranked by overall KPSF alignment, with
          deterministic financial flags.
        </p>
      </header>

      {leaderboard.length === 0 ? (
        <EmptyState
          title="Nothing to rank yet"
          message="Evaluate at least one NGO to see the leaderboard."
          ctaHref="/upload"
          ctaLabel="Start an evaluation"
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-navy-100 text-left">
                <th className="px-5 py-3.5 font-medium text-navy-400">#</th>
                <th className="px-5 py-3.5 font-medium text-navy-400">
                  Organisation
                </th>
                <th className="px-5 py-3.5 font-medium text-navy-400">
                  Alignment
                </th>
                {(Object.keys(VECTOR_LABELS) as VectorKey[]).map((k) => (
                  <th
                    key={k}
                    className="px-3 py-3.5 text-center font-medium text-navy-400"
                    title={VECTOR_LABELS[k]}
                  >
                    {VECTOR_LABELS[k].split(" ")[0]}
                  </th>
                ))}
                <th className="px-5 py-3.5 font-medium text-navy-400">
                  Risks
                </th>
                <th className="px-5 py-3.5 font-medium text-navy-400">
                  Financial flags
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {leaderboard.map((entry) => (
                <tr key={entry.grantee_id} className="hover:bg-navy-50/50">
                  <td className="px-5 py-4">
                    {entry.rank === 1 ? (
                      <Trophy className="h-4 w-4 text-gold-500" />
                    ) : (
                      <span className="text-navy-400">{entry.rank}</span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <Link
                      href={`/grantees/${entry.grantee_id}`}
                      className="font-medium text-navy-900 hover:text-navy-600 hover:underline"
                    >
                      {entry.name}
                    </Link>
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={clsx(
                        "font-display text-base font-semibold",
                        entry.overall_alignment >= 75
                          ? "text-emerald-600"
                          : entry.overall_alignment >= 50
                            ? "text-gold-600"
                            : "text-red-500"
                      )}
                    >
                      {entry.overall_alignment.toFixed(0)}%
                    </span>
                  </td>
                  {(Object.keys(VECTOR_LABELS) as VectorKey[]).map((k) => (
                    <td key={k} className="px-3 py-4 text-center text-navy-600">
                      {entry.vector_scores[k] ?? "—"}
                    </td>
                  ))}
                  <td className="px-5 py-4">
                    {entry.high_risk_count > 0 ? (
                      <span className="inline-flex items-center gap-1 text-red-600">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {entry.high_risk_count} high
                      </span>
                    ) : entry.medium_risk_count > 0 ? (
                      <span className="text-gold-600">
                        {entry.medium_risk_count} medium
                      </span>
                    ) : (
                      <span className="text-emerald-600">low</span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    {entry.financial_flags.length === 0 ? (
                      <span className="text-navy-300">none</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {entry.financial_flags.map((f) => (
                          <span
                            key={f.label}
                            title={f.value}
                            className={clsx(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ring-1 ring-inset",
                              f.severity === "high"
                                ? "bg-red-50 text-red-700 ring-red-600/20"
                                : "bg-gold-50 text-gold-700 ring-gold-600/20"
                            )}
                          >
                            <Flag className="h-3 w-3" />
                            {f.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
