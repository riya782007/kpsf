import { NextRequest, NextResponse } from "next/server";
import { runEvaluation } from "@/lib/evaluation/engine";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/evaluate
 * Body: { grantee_id: string }
 *
 * Runs the full evaluation pipeline: deterministic financial metrics →
 * RAG retrieval → five-vector evaluation with citation guard → question
 * generation → composite alignment → persisted evaluation.
 *
 * Returns { evaluation_id, scores, risks, questions, overall_alignment }.
 */
export async function POST(req: NextRequest) {
  let body: { grantee_id?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON body." }, { status: 400 });
  }

  const granteeId = body.grantee_id?.trim();
  if (!granteeId) {
    return NextResponse.json(
      { error: "grantee_id is required." },
      { status: 400 }
    );
  }

  try {
    const result = await runEvaluation(granteeId);
    return NextResponse.json({
      evaluation_id: result.evaluationId,
      scores: result.scores,
      risks: result.risks,
      questions: result.questions,
      overall_alignment: result.overallAlignment,
    });
  } catch (e) {
    console.error("Evaluation failed:", e);
    const message = e instanceof Error ? e.message : "Evaluation failed.";
    const status = message.includes("No processed documents") ? 422 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
