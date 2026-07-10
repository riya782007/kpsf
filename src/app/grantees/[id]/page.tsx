import { notFound } from "next/navigation";
import { FileText, HelpCircle, ShieldAlert, Sparkles } from "lucide-react";
import {
  getGrantee,
  getLatestEvaluation,
  listDocuments,
} from "@/lib/data/grantees";
import { getFinancialMetrics } from "@/lib/data/rank";
import { ScoreRing } from "@/components/ui/ScoreRing";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { VectorDetail } from "@/components/evaluation/VectorDetail";
import { FinancialCard } from "@/components/evaluation/FinancialCard";
import { BoardMemo } from "@/components/evaluation/BoardMemo";
import { ChatPanel } from "@/components/evaluation/ChatPanel";
import {
  VECTOR_LABELS,
  type GeneratedQuestion,
  type Risk,
  type StrategicBrief,
  type VectorKey,
  type VectorScore,
} from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Evaluation page — the demo centrepiece.
 * Overall alignment, five-vector scores, strategic brief, risk analysis,
 * generated questions, and a sources panel.
 */
export default async function GranteePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const grantee = await getGrantee(id).catch(() => null);
  if (!grantee) notFound();

  const [evaluation, documents, financialMetrics] = await Promise.all([
    getLatestEvaluation(id),
    listDocuments(id),
    getFinancialMetrics(id).catch(() => null),
  ]);

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-8">
        <p className="section-label mb-1">Evaluation Brief</p>
        <h1 className="font-display text-3xl font-semibold text-navy-900">
          {grantee.name}
        </h1>
        {grantee.description && (
          <p className="mt-1 max-w-2xl text-sm text-navy-500">
            {grantee.description}
          </p>
        )}
      </header>

      {!evaluation ? (
        <EmptyState
          title="Evaluation pending"
          message={
            documents.length > 0
              ? "Documents are uploaded. The evaluation engine (Phase 4) will populate this brief."
              : "No documents uploaded for this NGO yet."
          }
          ctaHref="/upload"
          ctaLabel="Upload documents"
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* ── Left column: scores ─────────────────────────── */}
          <div className="space-y-6 lg:col-span-2">
            {/* Overall + vectors */}
            <section className="card px-6 py-6">
              <div className="flex flex-wrap items-center gap-8">
                <ScoreRing
                  score={evaluation.overall_alignment ?? 0}
                  size={120}
                  label="Overall KPSF Alignment"
                />
                <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-5">
                  {(Object.keys(VECTOR_LABELS) as VectorKey[]).map((key) => {
                    const v = evaluation.scores?.[key] as
                      | VectorScore
                      | undefined;
                    return (
                      <ScoreRing
                        key={key}
                        score={v?.score ?? 0}
                        size={64}
                        label={VECTOR_LABELS[key]}
                      />
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Strategic brief */}
            <section className="card px-6 py-6">
              <SectionHeading icon={Sparkles} title="Strategic Brief" />
              <BriefBody brief={evaluation.brief as StrategicBrief} />
            </section>

            {/* Vector detail with evidence + citations */}
            <section className="card px-6 py-6">
              <SectionHeading icon={Sparkles} title="Score Breakdown" />
              <div>
                {(Object.keys(VECTOR_LABELS) as VectorKey[]).map((key) => (
                  <VectorDetail
                    key={key}
                    vectorKey={key}
                    score={evaluation.scores?.[key] as VectorScore | undefined}
                  />
                ))}
              </div>
            </section>

            {/* Risk analysis */}
            <section className="card px-6 py-6">
              <SectionHeading icon={ShieldAlert} title="Risk Profile" />
              <RiskList risks={(evaluation.risks ?? []) as Risk[]} />
            </section>

            {/* Questions */}
            <section className="card px-6 py-6">
              <SectionHeading
                icon={HelpCircle}
                title="Questions to Ask Before Funding"
              />
              <QuestionList
                questions={
                  (evaluation.generated_questions ?? []) as GeneratedQuestion[]
                }
              />
            </section>

            {/* NotebookLM-style document Q&A */}
            <ChatPanel granteeId={id} />
          </div>

          {/* ── Right column: sources + financials + memo ───── */}
          <aside className="space-y-6">
            <FinancialCard metrics={financialMetrics} />
            <BoardMemo granteeId={id} />
            <section className="card px-6 py-6">
              <SectionHeading icon={FileText} title="Sources" />
              {documents.length === 0 ? (
                <p className="text-sm text-navy-400">No documents.</p>
              ) : (
                <ul className="space-y-3">
                  {documents.map((d) => (
                    <li key={d.id} className="flex items-start gap-3">
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-navy-400" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-navy-800">
                          {d.filename}
                        </p>
                        <p className="text-xs capitalize text-navy-400">
                          {d.document_type.replace(/_/g, " ")}
                          {d.page_count ? ` · ${d.page_count} pages` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 border-t border-navy-100 pt-3 text-xs text-navy-400">
                Every claim in this brief cites one of these documents. Vector
                scores include per-claim citations (visible in Phase 5 detail
                view).
              </p>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

function SectionHeading({
  icon: Icon,
  title,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
}) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <Icon className="h-4 w-4 text-gold-600" />
      <h2 className="font-display text-lg font-semibold text-navy-900">
        {title}
      </h2>
    </div>
  );
}

function BriefBody({ brief }: { brief: StrategicBrief | undefined }) {
  if (!brief || !brief.summary) {
    return <p className="text-sm text-navy-400">Brief not generated yet.</p>;
  }
  const rows: { label: string; value: string }[] = [
    { label: "What they do", value: brief.what_they_do },
    { label: "Who they serve", value: brief.who_they_serve },
    { label: "Intervention model", value: brief.intervention_model },
  ];
  return (
    <div className="space-y-4 text-sm leading-relaxed text-navy-700">
      <p>{brief.summary}</p>
      <dl className="space-y-3">
        {rows
          .filter((r) => r.value)
          .map((r) => (
            <div key={r.label}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-navy-400">
                {r.label}
              </dt>
              <dd className="mt-0.5">{r.value}</dd>
            </div>
          ))}
      </dl>
      {brief.strengths?.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">
            Strengths
          </p>
          <ul className="mt-1 list-inside list-disc space-y-1">
            {brief.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function RiskList({ risks }: { risks: Risk[] }) {
  if (risks.length === 0) {
    return <p className="text-sm text-navy-400">No risks recorded yet.</p>;
  }
  return (
    <ul className="space-y-4">
      {risks.map((r, i) => (
        <li key={i} className="flex items-start gap-3">
          <RiskBadge severity={r.severity} />
          <div className="min-w-0 text-sm">
            <p className="font-medium capitalize text-navy-900">
              {r.category.replace(/_/g, " ")}
            </p>
            <p className="mt-0.5 text-navy-600">{r.detail}</p>
            {r.citation?.source_reference && (
              <p className="mt-1 text-xs text-navy-400">
                Source: {r.citation.source_reference}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function QuestionList({ questions }: { questions: GeneratedQuestion[] }) {
  if (questions.length === 0) {
    return <p className="text-sm text-navy-400">No questions generated yet.</p>;
  }
  return (
    <ol className="space-y-4">
      {questions.map((q, i) => (
        <li key={i} className="flex gap-3 text-sm">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
            {i + 1}
          </span>
          <div>
            <p className="font-medium text-navy-900">{q.question}</p>
            <p className="mt-0.5 text-navy-500">{q.rationale}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
