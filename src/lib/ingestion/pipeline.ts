import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { embedBatch } from "@/lib/ai/embeddings";
import { parsePdf } from "./pdf";
import { chunkDocument } from "./chunker";
import type { DocumentType, ProcessingStatus } from "@/lib/types";

/**
 * Ingestion pipeline: upload → parse → chunk → embed → store.
 *
 * Status transitions are persisted per document (uploaded → parsing →
 * chunking → embedding → ready | failed) so the UI can show real progress
 * and failures never leave a document in a lying state.
 */

export interface IngestFile {
  filename: string;
  documentType: DocumentType;
  buffer: ArrayBuffer;
}

export interface IngestResult {
  granteeId: string;
  documents: {
    id: string;
    filename: string;
    status: ProcessingStatus;
    chunkCount: number;
    error?: string;
  }[];
}

/** Find-or-create a grantee by name so re-uploads extend the same NGO. */
export async function upsertGrantee(name: string): Promise<string> {
  const db = supabaseAdmin();

  const { data: existing, error: findErr } = await db
    .from("grantees")
    .select("id")
    .ilike("name", name)
    .maybeSingle();
  if (findErr) throw new Error(`Grantee lookup failed: ${findErr.message}`);
  if (existing) return existing.id;

  const { data, error } = await db
    .from("grantees")
    .insert({ name })
    .select("id")
    .single();
  if (error) throw new Error(`Grantee creation failed: ${error.message}`);
  return data.id;
}

async function setStatus(
  documentId: string,
  status: ProcessingStatus,
  errorMessage?: string
) {
  const db = supabaseAdmin();
  await db
    .from("documents")
    .update({ status, error_message: errorMessage ?? null })
    .eq("id", documentId);
}

async function ingestOne(
  granteeId: string,
  file: IngestFile
): Promise<IngestResult["documents"][number]> {
  const db = supabaseAdmin();

  // 1. Create the document record
  const { data: doc, error: docErr } = await db
    .from("documents")
    .insert({
      grantee_id: granteeId,
      filename: file.filename,
      document_type: file.documentType,
      status: "uploaded",
    })
    .select("id")
    .single();
  if (docErr) throw new Error(`Document insert failed: ${docErr.message}`);
  const documentId = doc.id as string;

  try {
    // 2. Parse
    await setStatus(documentId, "parsing");
    const parsed = await parsePdf(file.buffer);

    await db
      .from("documents")
      .update({ raw_text: parsed.fullText, page_count: parsed.pageCount })
      .eq("id", documentId);

    // 3. Chunk
    await setStatus(documentId, "chunking");
    const chunks = chunkDocument(parsed, file.filename);
    if (chunks.length === 0) {
      throw new Error("Document produced no usable text chunks.");
    }

    // 4. Embed
    await setStatus(documentId, "embedding");
    const embeddings = await embedBatch(chunks.map((c) => c.text));

    // 5. Store chunks (batched insert to stay under payload limits)
    const rows = chunks.map((c, i) => ({
      document_id: documentId,
      chunk_index: c.chunkIndex,
      text: c.text,
      token_count: c.tokenCount,
      embedding: embeddings[i],
      source_reference: c.sourceReference,
      page_number: c.pageNumber,
    }));
    const BATCH = 100;
    for (let i = 0; i < rows.length; i += BATCH) {
      const { error: insErr } = await db
        .from("chunks")
        .insert(rows.slice(i, i + BATCH));
      if (insErr) throw new Error(`Chunk insert failed: ${insErr.message}`);
    }

    await setStatus(documentId, "ready");
    return {
      id: documentId,
      filename: file.filename,
      status: "ready",
      chunkCount: chunks.length,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await setStatus(documentId, "failed", message);
    return {
      id: documentId,
      filename: file.filename,
      status: "failed",
      chunkCount: 0,
      error: message,
    };
  }
}

export async function ingestFiles(
  granteeName: string,
  files: IngestFile[]
): Promise<IngestResult> {
  const granteeId = await upsertGrantee(granteeName);

  // Sequential per document: predictable memory use and clear status
  // progression. Fine for the MVP's 3–5 documents per NGO.
  const documents: IngestResult["documents"] = [];
  for (const file of files) {
    documents.push(await ingestOne(granteeId, file));
  }

  // Backfill priority-corpus embeddings so evaluation retrieval is ready.
  await ensurePriorityEmbeddings().catch((e) =>
    console.error("Priority corpus embedding backfill failed:", e)
  );

  return { granteeId, documents };
}

/**
 * Embed any KPSF priority statements that don't yet have embeddings
 * (e.g. the migration's seed rows, or new statements added by hand).
 */
export async function ensurePriorityEmbeddings(): Promise<number> {
  const db = supabaseAdmin();
  const { data: missing, error } = await db
    .from("kpsf_priority_corpus")
    .select("id, text")
    .is("embedding", null);
  if (error) throw new Error(`Priority corpus query failed: ${error.message}`);
  if (!missing || missing.length === 0) return 0;

  const embeddings = await embedBatch(missing.map((m) => m.text));
  for (let i = 0; i < missing.length; i++) {
    await db
      .from("kpsf_priority_corpus")
      .update({ embedding: embeddings[i] })
      .eq("id", missing[i].id);
  }
  return missing.length;
}
