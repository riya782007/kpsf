import Link from "next/link";
import { Upload, FileText, AlertTriangle } from "lucide-react";
import { listGranteesWithEvaluations } from "@/lib/data/grantees";
import { ScoreRing } from "@/components/ui/ScoreRing";
import { EmptyState } from "@/components/ui/EmptyState";
import type { GranteeWithEvaluation, Risk } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Dashboard — all evaluated NGOs with alignment scores and risk indicators.
 * Server component: data fetched via the data-access layer.
 */
export default async function DashboardPage() {
  let grantees: GranteeWithEvaluation[] = [];
  let connectionError: string | null = null;

  try {
    grantees = await listGranteesWithEvaluations();
  } catch (e) {
    connectionError = e instanceof Error ? e.message : String(e);
  }

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-8 flex items-end justify-between">
        <div>
          <p className="section-label mb-1">KP Singh Foundation</p>
          <h1 className="font-display text-3xl font-semibold text-navy-900">
            Grantee Evaluations
          </h1>
          <p className="mt-1 text-sm text-navy-500">
            Board-ready due diligence briefs, generated from proposal documents.
          </p>
        </div>
        <Link href="/upload" className="btn-primary">
          <Upload className="h-4 w-4" />
          New Evaluation
        </Link>
      </header>

      {connectionError ? (
        <div className="card border-red-200 bg-red-50 px-6 py-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
            <div>
              <p className="font-medium text-red-800">
                Database not connected yet
              </p>
              <p className="mt-1 text-sm text-red-700">
                Copy <code className="font-mono">.env.example</code> to{" "}
                <code className="font-mono">.env.local</code>, fill in your
                Supabase keys, and run{" "}
                <code className="font-mono">
                  supabase/migrations/0001_kpsf_schema.sql
                </code>{" "}
                in the Supabase SQL editor. Check{" "}
                <code className="font-mono">/api/health</code> to verify.
              </p>
            </div>
          </div>
        </div>
      ) : grantees.length === 0 ? (
        <EmptyState
          title="No evaluations yet"
          message="Upload an NGO's proposal, annual report and audited financials — you'll get a full evaluation brief in about a minute."
          ctaHref="/upload"
          ctaLabel="Start your first evaluation"
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {grantees.map((g) => (
            <GranteeCard key={g.id} grantee={g} />
          ))}
        </div>
      )}
    </div>
  );
}

function GranteeCard({ grantee }: { grantee: GranteeWithEvaluation }) {
  const ev = grantee.latest_evaluation;
  const risks = (ev?.risks ?? []) as Risk[];
  const highRisks = risks.filter((r) => r.severity === "high").length;

  return (
    <Link
      href={`/grantees/${grantee.id}`}
      className="card card-hover flex flex-col px-6 py-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-semibold text-navy-900">
            {grantee.name}
          </h2>
          <p className="mt-1 line-clamp-2 text-sm text-navy-500">
            {grantee.description ?? "No description yet."}
          </p>
        </div>
        {ev?.overall_alignment != null && (
          <ScoreRing score={ev.overall_alignment} size={64} />
        )}
      </div>

      <div className="mt-4 flex items-center gap-4 border-t border-navy-100 pt-4 text-xs text-navy-500">
        <span className="inline-flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5" />
          {grantee.document_count} document
          {grantee.document_count === 1 ? "" : "s"}
        </span>
        {ev ? (
          <span
            className={
              highRisks > 0
                ? "inline-flex items-center gap-1.5 font-medium text-red-600"
                : "inline-flex items-center gap-1.5 text-emerald-600"
            }
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {highRisks > 0
              ? `${highRisks} high risk${highRisks === 1 ? "" : "s"}`
              : "No high risks"}
          </span>
        ) : (
          <span className="text-navy-400">Not evaluated yet</span>
        )}
      </div>
    </Link>
  );
}
