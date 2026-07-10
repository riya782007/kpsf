import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getModelProvider, parseJsonResponse } from "@/lib/ai/provider";
import {
  EVALUATION_OUTPUT_SCHEMA,
  EVALUATION_SYSTEM_PROMPT,
  QUESTION_SYSTEM_PROMPT,
} from "@/lib/ai/prompts";
import {
  retrieveChunksMultiQuery,
  retrievePriorities,
  computeSemanticAlignment,
} from "@/lib/rag/retrieval";
import {
  assembleChunkContext,
  assemblePriorityContext,
  findInvalidCitations,
  type AssembledContext,
} from "@/lib/rag/context";
import { RISK_QUERIES, VECTOR_QUERIES } from "@/lib/rag/queries";
import {
  computeFinancialMetrics,
  describeMetrics,
  storeFinancialMetrics,
} from "@/lib/finance/metrics";
import { ensurePriorityEmbeddings } from "@/lib/ingestion/pipeline";
import type {
  Citation,
  EvaluationScores,
  GeneratedQuestion,
  Risk,
  StrategicBrief,
  VectorKey,
} from "@/lib/types";

/**
 * The evaluation engine — Phase 4.
 *
 * Pipeline (single POST /api/evaluate call, ~60–90s):
 *   1. Deterministic financial metrics (code computes, LLM only locates)
 *   2. Retrieval: per-vector NGO chunks + KPSF priority statements
 *   3. Evaluation prompt → scores + risks + strategic brief (JSON)
 *   4. Citation guard: strip citations that don't exist in provided context
 *   5. Question generator → 4–5 sharp due-diligence questions
 *   6. Composite alignment = LLM vector scores blended with pure-vector
 *      semantic alignment (deterministic code, not model output)
 *   7. Persist to evaluations
 */

interface EvaluationLlmOutput {
  scores: EvaluationScores;
  risks: Risk[];
  brief: StrategicBrief;
}

interface QuestionLlmOutput {
  questions: GeneratedQuestion[];
}

export interface RunEvaluationResult {
  evaluationId: string;
  scores: EvaluationScores;
  risks: Risk[];
  questions: GeneratedQuestion[];
  brief: StrategicBrief;
  overallAlignment: number;
}

/**
 * Run a JSON-mode completion with one retry. Truncation and rare malformed
 * output are transient (temperature > 0) — a single retry resolves most.
 */
async function completeJsonWithRetry<T>(
  req: Parameters<ReturnType<typeof getModelProvider>["complete"]>[0],
  attempts = 2
): Promise<{ data: T; model: string }> {
  const provider = getModelProvider();
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const response = await provider.complete(req);
      return { data: parseJsonResponse<T>(response.text), model: response.model };
    } catch (e) {
      lastError = e;
      console.warn(`JSON completion attempt ${i + 1} failed:`, e);
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Model JSON completion failed after retries.");
}

const VECTOR_WEIGHTS: Record<VectorKey, number> = {
  organisation: 0.2,
  leadership: 0.15,
  finance: 0.2,
  impact: 0.2,
  alignment: 0.25,
};

/** Share of the composite driven by pure-vector semantic similarity. */
const SEMANTIC_BLEND = 0.15;

export async function runEvaluation(
  granteeId: string
): Promise<RunEvaluationResult> {
  const db = supabaseAdmin();

  // Guard: grantee must exist and have ready documents.
  const { data: readyDocs, error: docErr } = await db
    .from("documents")
    .select("id")
    .eq("grantee_id", granteeId)
    .eq("status", "ready");
  if (docErr) throw new Error(`Document check failed: ${docErr.message}`);
  if (!readyDocs || readyDocs.length === 0) {
    throw new Error(
      "No processed documents for this grantee — upload documents first."
    );
  }

  await ensurePriorityEmbeddings().catch(() => 0);

  // ── 1. Deterministic financials ─────────────────────────────────────────
  const metrics = await computeFinancialMetrics(granteeId);
  await storeFinancialMetrics(granteeId, metrics);
  const metricsBlock = describeMetrics(metrics);

  // ── 2. Retrieval (all vectors + risks in one merged pass per group) ─────
  const allVectorQueries = (
    Object.keys(VECTOR_QUERIES) as VectorKey[]
  ).flatMap((k) => VECTOR_QUERIES[k]);

  const [evidenceChunks, riskChunks, priorities] = await Promise.all([
    retrieveChunksMultiQuery(granteeId, allVectorQueries, 5, 0.05),
    retrieveChunksMultiQuery(granteeId, RISK_QUERIES, 6, 0.05),
    retrievePriorities(
      "KPSF funding priorities, focus areas and grantee expectations",
      10,
      0
    ),
  ]);

  const evidenceContext = assembleChunkContext(evidenceChunks, 11000);
  const riskContext = assembleChunkContext(riskChunks, 5000);
  const priorityBlock = assemblePriorityContext(priorities);

  // ── 3. Evaluation prompt (with truncation-safe retry) ───────────────────
  const { data: evaluation, model: modelUsed } =
    await completeJsonWithRetry<EvaluationLlmOutput>({
      system: EVALUATION_SYSTEM_PROMPT,
      user: buildEvaluationUserPrompt(
        evidenceContext,
        riskContext,
        priorityBlock,
        metricsBlock
      ),
      jsonMode: true,
      maxTokens: 8000,
      temperature: 0.2,
    });

  // ── 4. Citation guard ───────────────────────────────────────────────────
  sanitizeCitations(evaluation, evidenceContext, riskContext);

  // ── 5. Questions (with retry) ───────────────────────────────────────────
  const {
    data: { questions },
  } = await completeJsonWithRetry<QuestionLlmOutput>({
    system: QUESTION_SYSTEM_PROMPT,
    user: `EVALUATION FINDINGS (scores, risks, brief):
${JSON.stringify({ scores: evaluation.scores, risks: evaluation.risks, brief: evaluation.brief }, null, 2)}

DETERMINISTIC FINANCIAL METRICS:
${metricsBlock}

RISK-RELEVANT DOCUMENT EXCERPTS:
${riskContext.text || "(none)"}

Return JSON: { "questions": [ { "question": "", "rationale": "" } ] } — exactly 4 or 5 questions. Keep each rationale under 30 words.`,
    jsonMode: true,
    maxTokens: 2000,
    temperature: 0.4,
  });

  // ── 6. Composite alignment (deterministic) ──────────────────────────────
  const semantic = await computeSemanticAlignment(granteeId).catch(() => 0);
  const overallAlignment = computeCompositeAlignment(
    evaluation.scores,
    semantic
  );

  // ── 7. Persist ──────────────────────────────────────────────────────────
  const { data: saved, error: saveErr } = await db
    .from("evaluations")
    .insert({
      grantee_id: granteeId,
      scores: evaluation.scores,
      risks: evaluation.risks,
      generated_questions: questions ?? [],
      brief: evaluation.brief,
      overall_alignment: overallAlignment,
      model_used: modelUsed,
      status: "ready",
    })
    .select("id")
    .single();
  if (saveErr) throw new Error(`Saving evaluation failed: ${saveErr.message}`);

  // Refresh grantee description from the brief summary (dashboard cards).
  if (evaluation.brief?.summary) {
    await db
      .from("grantees")
      .update({ description: evaluation.brief.summary.slice(0, 300) })
      .eq("id", granteeId);
  }

  return {
    evaluationId: saved.id,
    scores: evaluation.scores,
    risks: evaluation.risks,
    questions: questions ?? [],
    brief: evaluation.brief,
    overallAlignment,
  };
}

function buildEvaluationUserPrompt(
  evidence: AssembledContext,
  risk: AssembledContext,
  priorityBlock: string,
  metricsBlock: string
): string {
  return `Evaluate this NGO for KPSF funding.

═══ KPSF PRIORITIES (compare the NGO against these) ═══
${priorityBlock}

═══ PRE-COMPUTED FINANCIAL METRICS (quote verbatim, never recompute) ═══
${metricsBlock}

═══ NGO DOCUMENT EXCERPTS ═══
${evidence.text || "(no excerpts retrieved)"}

═══ ADDITIONAL RISK-RELEVANT EXCERPTS ═══
${risk.text || "(none)"}

═══ TASK ═══
Score the five vectors (0–100): organisation (what they do and how well), leadership (team and governance quality), finance (financial strength — ground this in the pre-computed metrics), impact (evidence of outcomes and potential), alignment (fit with KPSF priorities above).

Identify risks across: financial, governance, execution, dependency, missing_info. Include a "missing_info" risk for every material gap in the documentation.

Write the strategic brief in plain English.

Return JSON exactly in this shape:
${EVALUATION_OUTPUT_SCHEMA}`;
}

/**
 * Remove citations referencing sources that were never in the provided
 * context — enforcement of "never invent facts", not just a prompt request.
 */
function sanitizeCitations(
  evaluation: EvaluationLlmOutput,
  ...contexts: AssembledContext[]
): void {
  const merged: AssembledContext = {
    text: "",
    chunkIds: [],
    sources: contexts.flatMap((c) => c.sources),
    tokenEstimate: 0,
  };

  const clean = (citations: Citation[] | undefined): Citation[] => {
    if (!citations) return [];
    const refs = citations.map((c) => c.source_reference);
    const invalid = new Set(findInvalidCitations(refs, merged));
    return citations.filter((c) => !invalid.has(c.source_reference));
  };

  for (const key of Object.keys(evaluation.scores ?? {}) as VectorKey[]) {
    const v = evaluation.scores[key];
    if (v) v.citations = clean(v.citations);
  }
  for (const r of evaluation.risks ?? []) {
    if (
      r.citation &&
      findInvalidCitations([r.citation.source_reference], merged).length > 0
    ) {
      delete r.citation;
    }
  }
}

function computeCompositeAlignment(
  scores: EvaluationScores,
  semanticAlignment: number // 0–1
): number {
  let weighted = 0;
  let weightTotal = 0;
  for (const key of Object.keys(VECTOR_WEIGHTS) as VectorKey[]) {
    const s = scores?.[key]?.score;
    if (typeof s === "number" && Number.isFinite(s)) {
      weighted += Math.max(0, Math.min(100, s)) * VECTOR_WEIGHTS[key];
      weightTotal += VECTOR_WEIGHTS[key];
    }
  }
  const llmComponent = weightTotal > 0 ? weighted / weightTotal : 0;
  const composite =
    llmComponent * (1 - SEMANTIC_BLEND) + semanticAlignment * 100 * SEMANTIC_BLEND;
  return Math.round(composite * 10) / 10;
}
