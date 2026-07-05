import { NextResponse } from "next/server";

/**
 * POST /api/ingest — PDF ingestion pipeline.
 * Upload → extract text → chunk (500–800 tokens) → embed → store with
 * source references.
 *
 * Implemented in PHASE 2. Stubbed now so the frontend contract is stable.
 */
export async function POST() {
  return NextResponse.json(
    {
      error: "Not implemented yet",
      phase: 2,
      contract: {
        method: "POST",
        body: "multipart/form-data: files[] (PDF), grantee_name, document_types[]",
        returns: "{ grantee_id, documents: [{ id, filename, status }] }",
      },
    },
    { status: 501 }
  );
}
