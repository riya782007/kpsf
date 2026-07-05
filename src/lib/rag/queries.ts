import type { VectorKey } from "@/lib/types";

/**
 * Retrieval query templates.
 *
 * Each evaluation vector retrieves with MULTIPLE targeted queries rather than
 * one generic one — embedding search rewards specificity. Results are merged
 * and deduped in retrieval.ts.
 */

export const VECTOR_QUERIES: Record<VectorKey, string[]> = {
  organisation: [
    "programs, activities and services the organisation runs",
    "mission, history and geographic coverage of the organisation",
    "beneficiaries served, communities and target population",
  ],
  leadership: [
    "founder, CEO, executive director and senior management team background",
    "board of directors, trustees, governance structure and oversight",
    "staff strength, team experience and organisational capacity",
  ],
  finance: [
    "total income, expenditure, budget and financial position",
    "funding sources, donors, grants received and revenue breakdown",
    "reserves, surplus, deficit, audit findings and financial controls",
  ],
  impact: [
    "outcomes, results, impact metrics and beneficiaries reached",
    "monitoring and evaluation, third-party assessments, evidence of effectiveness",
    "scale, growth trajectory and plans for expansion or replication",
  ],
  alignment: [
    "focus areas, sectors and priorities of the organisation's work",
    "theory of change, intervention model and systemic approach",
    "sustainability plan and long-term vision",
  ],
};

/** Queries for the risk analysis pass. */
export const RISK_QUERIES: string[] = [
  "financial risks, deficits, dependency on single donor, funding concentration",
  "governance issues, board independence, related-party transactions, compliance",
  "execution challenges, delays, staff turnover, key person dependency",
  "audit qualifications, internal control weaknesses, statutory compliance",
];

/** Queries for deterministic financial-figure extraction (Phase 4). */
export const FINANCIAL_FIGURE_QUERIES: string[] = [
  "total income total revenue receipts for the year",
  "total expenditure total expenses spending for the year",
  "grant amount requested project budget proposal amount",
  "donor-wise funding breakdown major donors contribution",
  "reserves surplus corpus fund balance carried forward",
];
