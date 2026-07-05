/**
 * Shared domain types for the KPSF Grantee Evaluation Agent.
 * These mirror the Supabase schema (supabase/migrations/0001_kpsf_schema.sql).
 */

export type DocumentType =
  | "proposal"
  | "annual_report"
  | "audited_financials"
  | "supporting";

export type ProcessingStatus =
  | "uploaded"
  | "parsing"
  | "chunking"
  | "embedding"
  | "ready"
  | "failed";

export interface Grantee {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface GranteeDocument {
  id: string;
  grantee_id: string;
  filename: string;
  document_type: DocumentType;
  raw_text: string | null;
  page_count: number | null;
  status: ProcessingStatus;
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Chunk {
  id: string;
  document_id: string;
  chunk_index: number;
  text: string;
  token_count: number | null;
  source_reference: string | null;
  page_number: number | null;
}

export interface RetrievedChunk {
  id: string;
  document_id: string;
  text: string;
  source_reference: string | null;
  page_number: number | null;
  similarity: number;
}

export interface KpsfPriority {
  id: string;
  text: string;
  category: string;
  weight: number;
  similarity?: number;
}

// ── Evaluation output structures ─────────────────────────────────────────────

export type VectorKey =
  | "organisation"
  | "leadership"
  | "finance"
  | "impact"
  | "alignment";

export const VECTOR_LABELS: Record<VectorKey, string> = {
  organisation: "Organisational Work",
  leadership: "Leadership Quality",
  finance: "Financial Strength",
  impact: "Impact Potential",
  alignment: "KPSF Alignment",
};

export interface Citation {
  source_reference: string; // "annual_report.pdf, p.12"
  quote?: string;
}

export interface VectorScore {
  score: number; // 0–100
  reason: string;
  evidence: string;
  citations: Citation[];
}

export type EvaluationScores = Record<VectorKey, VectorScore>;

export type RiskCategory =
  | "financial"
  | "governance"
  | "execution"
  | "dependency"
  | "missing_info";

export type RiskSeverity = "low" | "medium" | "high";

export interface Risk {
  category: RiskCategory;
  severity: RiskSeverity;
  detail: string;
  evidence: string;
  citation?: Citation;
}

export interface GeneratedQuestion {
  question: string;
  rationale: string;
}

export interface StrategicBrief {
  summary: string; // plain-English NGO summary
  what_they_do: string;
  who_they_serve: string;
  intervention_model: string;
  strengths: string[];
}

/**
 * Deterministic financial metrics — computed in backend code, never by the LLM.
 */
export interface FinancialMetrics {
  id: string;
  grantee_id: string;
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
  computed_at: string;
}

export interface Evaluation {
  id: string;
  grantee_id: string;
  scores: EvaluationScores;
  risks: Risk[];
  generated_questions: GeneratedQuestion[];
  brief: StrategicBrief;
  overall_alignment: number | null;
  model_used: string | null;
  status: ProcessingStatus;
  created_at: string;
}

export interface GranteeWithEvaluation extends Grantee {
  latest_evaluation: Evaluation | null;
  document_count: number;
}
