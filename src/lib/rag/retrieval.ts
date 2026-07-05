import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { embedBatch, embedQuery } from "@/lib/ai/embeddings";
import type { KpsfPriority, RetrievedChunk } from "@/lib/types";

/**
 * RAG retrieval — thin, typed wrappers over the Postgres RPCs defined in the
 * migration (match_chunks / match_kpsf_priorities), plus multi-query search
 * with rank-aware deduplication.
 */

export async function retrieveChunks(
  granteeId: string,
  query: string,
  matchCount = 12,
  minSimilarity = 0.1
): Promise<RetrievedChunk[]> {
  const embedding = await embedQuery(query);
  const db = supabaseAdmin();
  const { data, error } = await db.rpc("match_chunks", {
    query_embedding: embedding,
    p_grantee_id: granteeId,
    match_count: matchCount,
    min_similarity: minSimilarity,
  });
  if (error) throw new Error(`Chunk retrieval failed: ${error.message}`);
  return (data ?? []) as RetrievedChunk[];
}

export async function retrievePriorities(
  query: string,
  matchCount = 8,
  minSimilarity = 0.1
): Promise<KpsfPriority[]> {
  const embedding = await embedQuery(query);
  const db = supabaseAdmin();
  const { data, error } = await db.rpc("match_kpsf_priorities", {
    query_embedding: embedding,
    match_count: matchCount,
    min_similarity: minSimilarity,
  });
  if (error) throw new Error(`Priority retrieval failed: ${error.message}`);
  return (data ?? []) as KpsfPriority[];
}

/**
 * Run several queries against a grantee's chunks and merge results.
 * Dedupe keeps each chunk's BEST similarity across queries; final order is
 * by that best score. One embedBatch call for all queries (fewer round trips).
 */
export async function retrieveChunksMultiQuery(
  granteeId: string,
  queries: string[],
  perQueryCount = 6,
  minSimilarity = 0.1
): Promise<RetrievedChunk[]> {
  const embeddings = await embedBatch(queries);
  const db = supabaseAdmin();

  const results = await Promise.all(
    embeddings.map(async (embedding) => {
      const { data, error } = await db.rpc("match_chunks", {
        query_embedding: embedding,
        p_grantee_id: granteeId,
        match_count: perQueryCount,
        min_similarity: minSimilarity,
      });
      if (error) throw new Error(`Chunk retrieval failed: ${error.message}`);
      return (data ?? []) as RetrievedChunk[];
    })
  );

  const best = new Map<string, RetrievedChunk>();
  for (const chunk of results.flat()) {
    const existing = best.get(chunk.id);
    if (!existing || chunk.similarity > existing.similarity) {
      best.set(chunk.id, chunk);
    }
  }
  return [...best.values()].sort((a, b) => b.similarity - a.similarity);
}

/**
 * Semantic alignment signal: how close is the NGO's own content to KPSF's
 * priority corpus? Used by /api/rank alongside LLM scores (Phase 5).
 * Returns 0–1 (mean of top-k chunk↔priority best similarities).
 */
export async function computeSemanticAlignment(
  granteeId: string,
  topK = 20
): Promise<number> {
  const db = supabaseAdmin();

  const { data: priorities, error } = await db
    .from("kpsf_priority_corpus")
    .select("id, text, category, weight")
    .not("embedding", "is", null);
  if (error) throw new Error(`Priority corpus load failed: ${error.message}`);
  if (!priorities || priorities.length === 0) return 0;

  const priorityEmbeddings = await embedBatch(priorities.map((p) => p.text));

  let weightedSum = 0;
  let weightTotal = 0;
  for (let i = 0; i < priorities.length; i++) {
    const { data, error: rpcErr } = await db.rpc("match_chunks", {
      query_embedding: priorityEmbeddings[i],
      p_grantee_id: granteeId,
      match_count: Math.max(3, Math.floor(topK / priorities.length)),
      min_similarity: 0,
    });
    if (rpcErr) throw new Error(`Alignment retrieval failed: ${rpcErr.message}`);
    const sims = ((data ?? []) as RetrievedChunk[]).map((c) => c.similarity);
    if (sims.length > 0) {
      const mean = sims.reduce((a, b) => a + b, 0) / sims.length;
      const w = Number(priorities[i].weight) || 1;
      weightedSum += mean * w;
      weightTotal += w;
    }
  }
  return weightTotal > 0 ? weightedSum / weightTotal : 0;
}
