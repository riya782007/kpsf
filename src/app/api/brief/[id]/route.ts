import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getModelProvider } from "@/lib/ai/provider";
import { BRIEF_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { getGrantee, getLatestEvaluation } from "@/lib/data/grantees";
import type { FinancialMetrics } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * GET /api/brief/:id   (:id = grantee id)
 *
 * Renders the latest evaluation as a board-ready memo:
 *   Section 1 — Opportunity Summary
 *   Section 2 — Risk Profile
 *   Section 3 — Questions to Ask
 *
 * Structured data comes straight from the stored evaluation; the LLM only
 * writes the executive prose around it.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const grantee = await getGrantee(id).catch(() => null);
  if (!grantee) {
    return NextResponse.json({ error: "Grantee not found." }, { status: 404 });
  }

  const evaluation = await getLatestEvaluation(id);
  if (!evaluation) {
    return NextResponse.json(
      { error: "No evaluation exists for this grantee yet." },
      { status: 404 }
    );
  }

  const db = supabaseAdmin();
  const { data: metrics } = await db
    .from("financial_metrics")
    .select("*")
    .eq("grantee_id", id)
    .order("computed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  try {
    const provider = getModelProvider();
    const response = await provider.complete({
      system: BRIEF_SYSTEM_PROMPT,
      user: buildBriefPrompt(grantee.name, evaluation, metrics),
      maxTokens: 2500,
      temperature: 0.3,
    });

    return NextResponse.json({
      grantee_id: id,
      grantee_name: grantee.name,
      evaluation_id: evaluation.id,
      overall_alignment: evaluation.overall_alignment,
      memo: response.text,
      // Raw structured data for UI rendering alongside the memo
      brief: evaluation.brief,
      risks: evaluation.risks,
      questions: evaluation.generated_questions,
      financial_metrics: metrics ?? null,
    });
  } catch (e) {
    console.error("Brief generation failed:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Brief generation failed." },
      { status: 500 }
    );
  }
}

function buildBriefPrompt(
  granteeName: string,
  evaluation: NonNullable<Awaited<ReturnType<typeof getLatestEvaluation>>>,
  metrics: FinancialMetrics | null
): string {
  return `Write the KPSF leadership memo for "${granteeName}".

EVALUATION DATA:
${JSON.stringify(
    {
      overall_alignment: evaluation.overall_alignment,
      scores: evaluation.scores,
      risks: evaluation.risks,
      brief: evaluation.brief,
      questions: evaluation.generated_questions,
    },
    null,
    2
  )}

DETERMINISTIC FINANCIAL METRICS (quote verbatim):
${JSON.stringify(metrics ?? "not available", null, 2)}

FORMAT (markdown):
# Evaluation Brief: ${granteeName}

## 1. Opportunity Summary
(what they do, who they serve, intervention model, strengths, alignment with KPSF — 2 short paragraphs max)

## 2. Risk Profile
(each material risk with severity and evidence, financial metrics woven in, explicit "information gaps" paragraph)

## 3. Questions to Ask
(the generated questions, numbered, each with its one-line rationale)

Keep the whole memo under 600 words.`;
}
