import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getModelProvider, parseJsonResponse } from "@/lib/ai/provider";
import { retrieveChunksMultiQuery } from "@/lib/rag/retrieval";
import { assembleChunkContext } from "@/lib/rag/context";
import { FINANCIAL_FIGURE_QUERIES } from "@/lib/rag/queries";
import { parseAmount, round, safeRatio } from "./parse";

/**
 * Deterministic financial metrics.
 *
 * Division of labour (the core anti-hallucination design):
 *   - The LLM is used ONLY as a locator: it finds financial figures in the
 *     retrieved text and returns them VERBATIM with citations. It never
 *     computes, converts, or aggregates.
 *   - All parsing (parse.ts) and all ratio computation (below) is plain
 *     TypeScript. Missing inputs produce null metrics — never guesses.
 */

interface LocatedFigure {
  field: string;
  value_text: string; // verbatim from document, e.g. "₹4,52,00,000"
  fiscal_year: string | null;
  source_reference: string;
  context_note: string;
}

interface FigureExtraction {
  total_income: LocatedFigure | null;
  total_expenditure: LocatedFigure | null;
  total_budget: LocatedFigure | null;
  requested_grant_amount: LocatedFigure | null;
  reserves: LocatedFigure | null;
  top_donor_contribution: LocatedFigure | null;
  donor_breakdown: LocatedFigure[];
}

const FIGURE_LOCATOR_SYSTEM = `You are a financial data locator. You find figures in NGO financial documents and return them VERBATIM.

STRICT RULES:
1. Copy figures EXACTLY as written in the text (e.g. "₹4,52,00,000", "Rs. 45.2 lakhs"). Do not convert, normalise, round, or compute anything.
2. Every figure must include the source_reference of the excerpt it came from.
3. If a figure is not present in the provided excerpts, return null for that field. NEVER estimate or infer.
4. If multiple years are present, prefer the most recent fiscal year and record which year each figure belongs to.
5. donor_breakdown: list each named donor/funder with their verbatim contribution amount if stated.
6. Output valid JSON only.`;

export interface ComputedMetrics {
  fiscal_year: string | null;
  total_income: number | null;
  total_expenditure: number | null;
  total_budget: number | null;
  requested_grant_amount: number | null;
  grant_dependency_ratio: number | null;
  funding_concentration: number | null;
  months_of_runway: number | null;
  surplus_ratio: number | null;
  source_figures: Record<string, unknown>;
}

export async function computeFinancialMetrics(
  granteeId: string
): Promise<ComputedMetrics> {
  // 1. Retrieve financially relevant chunks
  const chunks = await retrieveChunksMultiQuery(
    granteeId,
    FINANCIAL_FIGURE_QUERIES,
    8,
    0.05
  );
  const context = assembleChunkContext(chunks, 10000);

  // 2. LLM locates figures verbatim (no computation)
  const provider = getModelProvider();
  const response = await provider.complete({
    system: FIGURE_LOCATOR_SYSTEM,
    user: `Locate the following figures in these excerpts from an NGO's documents.

EXCERPTS:
${context.text || "(no financial excerpts found)"}

Return JSON exactly in this shape (null where not found):
{
  "total_income": { "field": "total_income", "value_text": "", "fiscal_year": null, "source_reference": "", "context_note": "" },
  "total_expenditure": null,
  "total_budget": null,
  "requested_grant_amount": null,
  "reserves": null,
  "top_donor_contribution": null,
  "donor_breakdown": []
}`,
    jsonMode: true,
    maxTokens: 2000,
    temperature: 0,
  });

  const extraction = parseJsonResponse<FigureExtraction>(response.text);

  // 3. Deterministic parsing + computation (pure code from here on)
  const income = parseFigure(extraction.total_income);
  const expenditure = parseFigure(extraction.total_expenditure);
  const budget = parseFigure(extraction.total_budget);
  const grant = parseFigure(extraction.requested_grant_amount);
  const reserves = parseFigure(extraction.reserves);
  const topDonor = parseFigure(extraction.top_donor_contribution);

  const donorValues = (extraction.donor_breakdown ?? [])
    .map((d) => parseFigure(d))
    .filter((v): v is number => v != null);

  // Funding concentration: top donor share of income; fall back to largest
  // donor in the breakdown.
  const largestDonor =
    topDonor ?? (donorValues.length > 0 ? Math.max(...donorValues) : null);
  const fundingConcentration = safeRatio(largestDonor, income);

  // Grant dependency: requested grant relative to total budget (or income
  // when no budget figure exists).
  const grantDependency =
    safeRatio(grant, budget) ?? safeRatio(grant, income);

  // Runway: reserves / average monthly expenditure.
  const monthlyExpenditure =
    expenditure != null ? expenditure / 12 : null;
  const runway = safeRatio(reserves, monthlyExpenditure);

  // Surplus ratio: (income − expenditure) / income.
  const surplus =
    income != null && expenditure != null
      ? safeRatio(income - expenditure, income)
      : null;

  return {
    fiscal_year:
      extraction.total_income?.fiscal_year ??
      extraction.total_expenditure?.fiscal_year ??
      null,
    total_income: income,
    total_expenditure: expenditure,
    total_budget: budget,
    requested_grant_amount: grant,
    grant_dependency_ratio: round(grantDependency),
    funding_concentration: round(fundingConcentration),
    months_of_runway: round(runway, 1),
    surplus_ratio: round(surplus),
    // Full provenance: verbatim texts + citations, for the sources panel.
    source_figures: extraction as unknown as Record<string, unknown>,
  };
}

function parseFigure(fig: LocatedFigure | null | undefined): number | null {
  if (!fig?.value_text) return null;
  return parseAmount(fig.value_text)?.value ?? null;
}

export async function storeFinancialMetrics(
  granteeId: string,
  metrics: ComputedMetrics
): Promise<void> {
  const db = supabaseAdmin();
  const { error } = await db.from("financial_metrics").upsert(
    {
      grantee_id: granteeId,
      fiscal_year: metrics.fiscal_year ?? "unknown",
      total_income: metrics.total_income,
      total_expenditure: metrics.total_expenditure,
      total_budget: metrics.total_budget,
      requested_grant_amount: metrics.requested_grant_amount,
      grant_dependency_ratio: metrics.grant_dependency_ratio,
      funding_concentration: metrics.funding_concentration,
      months_of_runway: metrics.months_of_runway,
      surplus_ratio: metrics.surplus_ratio,
      source_figures: metrics.source_figures,
      computed_at: new Date().toISOString(),
    },
    { onConflict: "grantee_id,fiscal_year" }
  );
  if (error) throw new Error(`Storing financial metrics failed: ${error.message}`);
}

/** Human-readable summary of computed metrics for prompt injection. */
export function describeMetrics(m: ComputedMetrics): string {
  const pct = (v: number | null) =>
    v == null ? "insufficient information" : `${(v * 100).toFixed(1)}%`;
  const amt = (v: number | null) =>
    v == null ? "insufficient information" : v.toLocaleString("en-IN");

  return [
    `Fiscal year: ${m.fiscal_year ?? "unknown"}`,
    `Total income: ${amt(m.total_income)}`,
    `Total expenditure: ${amt(m.total_expenditure)}`,
    `Total budget: ${amt(m.total_budget)}`,
    `Requested grant amount: ${amt(m.requested_grant_amount)}`,
    `Grant dependency ratio (requested grant / budget): ${pct(m.grant_dependency_ratio)}`,
    `Funding concentration (largest donor / income): ${pct(m.funding_concentration)}`,
    `Months of runway (reserves / monthly expenditure): ${m.months_of_runway ?? "insufficient information"}`,
    `Surplus ratio ((income − expenditure) / income): ${pct(m.surplus_ratio)}`,
    ``,
    `These figures were computed deterministically by backend code from verbatim document extracts. Quote them as-is; do not recompute or derive new numbers.`,
  ].join("\n");
}
