import { NextResponse } from "next/server";

/**
 * POST /api/evaluate — runs the five-vector evaluation for a grantee.
 * Retrieves NGO chunks + KPSF priority chunks, runs the evaluation prompt,
 * computes financial metrics deterministically in code, stores the result.
 *
 * Implemented in PHASE 4. Stubbed now so the frontend contract is stable.
 */
export async function POST() {
  return NextResponse.json(
    {
      error: "Not implemented yet",
      phase: 4,
      contract: {
        method: "POST",
        body: "{ grantee_id }",
        returns:
          "{ evaluation_id, scores: { organisation, leadership, finance, impact, alignment }, risks: [], questions: [] }",
      },
    },
    { status: 501 }
  );
}
