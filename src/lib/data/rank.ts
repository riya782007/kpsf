import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type {
  Evaluation,
  FinancialMetrics,
  Risk,
  VectorKey,
} from "@/lib/types";

/**
 * Leaderboard builder — compares evaluated NGOs on:
 *   1. Overall alignment (LLM vectors + semantic similarity composite)
 *   2. Per-vector scores
 *   3. Deterministic financial health flags
 *
 * Pure data assembly: every number here was already computed elsewhere
 * (evaluation engine / financial engine). No AI calls.
 */

export interface FinancialFlag {
  label: string;
  severity: "high" | "medium";
  value: string;
}

export interface LeaderboardEntry {
  rank: number;
  grantee_id: string;
  name: string;
  description: string | null;
  overall_alignment: number;
  vector_scores: Partial<Record<VectorKey, number>>;
  high_risk_count: number;
  medium_risk_count: number;
  financial_flags: FinancialFlag[];
  evaluated_at: string;
}

/** Thresholds for deterministic financial warnings. */
const FLAGS = {
  GRANT_DEPENDENCY: 0.5, // KPSF grant would be >50% of budget
  FUNDING_CONCENTRATION: 0.5, // one donor >50% of income
  MIN_RUNWAY_MONTHS: 3,
  NEGATIVE_SURPLUS: 0,
} as const;

function financialFlags(m: FinancialMetrics | undefined): FinancialFlag[] {
  if (!m) return [];
  const flags: FinancialFlag[] = [];

  if (
    m.grant_dependency_ratio != null &&
    m.grant_dependency_ratio > FLAGS.GRANT_DEPENDENCY
  ) {
    flags.push({
      label: "High grant dependency",
      severity: "high",
      value: `${(m.grant_dependency_ratio * 100).toFixed(0)}% of budget`,
    });
  }
  if (
    m.funding_concentration != null &&
    m.funding_concentration > FLAGS.FUNDING_CONCENTRATION
  ) {
    flags.push({
      label: "Concentrated funding",
      severity: "high",
      value: `top donor ${(m.funding_concentration * 100).toFixed(0)}% of income`,
    });
  }
  if (
    m.months_of_runway != null &&
    m.months_of_runway < FLAGS.MIN_RUNWAY_MONTHS
  ) {
    flags.push({
      label: "Thin reserves",
      severity: "medium",
      value: `${m.months_of_runway} months runway`,
    });
  }
  if (m.surplus_ratio != null && m.surplus_ratio < FLAGS.NEGATIVE_SURPLUS) {
    flags.push({
      label: "Operating deficit",
      severity: "medium",
      value: `${(m.surplus_ratio * 100).toFixed(1)}% of income`,
    });
  }
  return flags;
}

export async function buildLeaderboard(): Promise<LeaderboardEntry[]> {
  const db = supabaseAdmin();

  const [{ data: grantees, error: gErr }, { data: evals, error: eErr }, { data: metrics, error: mErr }] =
    await Promise.all([
      db.from("grantees").select("id, name, description"),
      db
        .from("evaluations")
        .select("*")
        .order("created_at", { ascending: false }),
      db
        .from("financial_metrics")
        .select("*")
        .order("computed_at", { ascending: false }),
    ]);
  if (gErr) throw new Error(`Leaderboard grantees failed: ${gErr.message}`);
  if (eErr) throw new Error(`Leaderboard evaluations failed: ${eErr.message}`);
  if (mErr) throw new Error(`Leaderboard metrics failed: ${mErr.message}`);

  const latestEval = new Map<string, Evaluation>();
  for (const e of (evals ?? []) as Evaluation[]) {
    if (!latestEval.has(e.grantee_id)) latestEval.set(e.grantee_id, e);
  }
  const latestMetrics = new Map<string, FinancialMetrics>();
  for (const m of (metrics ?? []) as FinancialMetrics[]) {
    if (!latestMetrics.has(m.grantee_id)) latestMetrics.set(m.grantee_id, m);
  }

  const entries = (grantees ?? [])
    .map((g) => {
      const ev = latestEval.get(g.id);
      if (!ev || ev.overall_alignment == null) return null;

      const risks = (ev.risks ?? []) as Risk[];
      const vectorScores: Partial<Record<VectorKey, number>> = {};
      for (const key of Object.keys(ev.scores ?? {}) as VectorKey[]) {
        const s = ev.scores[key]?.score;
        if (typeof s === "number") vectorScores[key] = s;
      }

      return {
        rank: 0,
        grantee_id: g.id,
        name: g.name,
        description: g.description,
        overall_alignment: Number(ev.overall_alignment),
        vector_scores: vectorScores,
        high_risk_count: risks.filter((r) => r.severity === "high").length,
        medium_risk_count: risks.filter((r) => r.severity === "medium").length,
        financial_flags: financialFlags(latestMetrics.get(g.id)),
        evaluated_at: ev.created_at,
      } satisfies LeaderboardEntry;
    })
    .filter((e): e is LeaderboardEntry => e !== null)
    .sort((a, b) => b.overall_alignment - a.overall_alignment);

  entries.forEach((e, i) => (e.rank = i + 1));
  return entries;
}

export async function getFinancialMetrics(
  granteeId: string
): Promise<FinancialMetrics | null> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("financial_metrics")
    .select("*")
    .eq("grantee_id", granteeId)
    .order("computed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Financial metrics load failed: ${error.message}`);
  return data as FinancialMetrics | null;
}
