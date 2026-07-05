import { NextRequest, NextResponse } from "next/server";
import { ingestFiles, type IngestFile } from "@/lib/ingestion/pipeline";
import type { DocumentType } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300; // PDF parsing + embedding can take a while

const MAX_FILES = 10;
const MAX_FILE_MB = 20;

const VALID_TYPES: DocumentType[] = [
  "proposal",
  "annual_report",
  "audited_financials",
  "supporting",
];

/**
 * POST /api/ingest
 * multipart/form-data:
 *   grantee_name    string
 *   files           File[] (PDF)
 *   document_types  string[] (parallel to files)
 *
 * Returns { grantee_id, documents: [{ id, filename, status, chunkCount, error? }] }
 */
export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data." },
      { status: 400 }
    );
  }

  const granteeName = (form.get("grantee_name") as string | null)?.trim();
  if (!granteeName) {
    return NextResponse.json(
      { error: "grantee_name is required." },
      { status: 400 }
    );
  }

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  const types = form.getAll("document_types").map(String);

  if (files.length === 0) {
    return NextResponse.json(
      { error: "At least one PDF file is required." },
      { status: 400 }
    );
  }
  if (files.length > MAX_FILES) {
    return NextResponse.json(
      { error: `Too many files — maximum ${MAX_FILES} per upload.` },
      { status: 400 }
    );
  }

  const ingestInputs: IngestFile[] = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return NextResponse.json(
        { error: `"${file.name}" is not a PDF.` },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      return NextResponse.json(
        { error: `"${file.name}" exceeds ${MAX_FILE_MB} MB.` },
        { status: 400 }
      );
    }
    const rawType = types[i];
    const documentType: DocumentType = VALID_TYPES.includes(
      rawType as DocumentType
    )
      ? (rawType as DocumentType)
      : "supporting";

    ingestInputs.push({
      filename: file.name,
      documentType,
      buffer: await file.arrayBuffer(),
    });
  }

  try {
    const result = await ingestFiles(granteeName, ingestInputs);
    const anyReady = result.documents.some((d) => d.status === "ready");

    return NextResponse.json(
      {
        grantee_id: result.granteeId,
        documents: result.documents,
      },
      { status: anyReady ? 200 : 422 }
    );
  } catch (e) {
    console.error("Ingestion failed:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Ingestion failed." },
      { status: 500 }
    );
  }
}
