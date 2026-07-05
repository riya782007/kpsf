import "server-only";
import type { KpsfPriority, RetrievedChunk } from "@/lib/types";
import { estimateTokens } from "@/lib/ingestion/chunker";

/**
 * Context assembly — turns retrieved chunks into the evidence block the
 * evaluation prompt consumes. Every excerpt is labelled with its
 * source_reference so the model can cite (and we can verify citations).
 */

const DEFAULT_CONTEXT_TOKEN_BUDGET = 12000;

export interface AssembledContext {
  text: string;
  chunkIds: string[];
  sources: string[]; // distinct source references included
  tokenEstimate: number;
}

export function assembleChunkContext(
  chunks: RetrievedChunk[],
  tokenBudget = DEFAULT_CONTEXT_TOKEN_BUDGET
): AssembledContext {
  const included: RetrievedChunk[] = [];
  let used = 0;

  for (const chunk of chunks) {
    const cost = estimateTokens(chunk.text) + 30; // + header overhead
    if (used + cost > tokenBudget) break;
    included.push(chunk);
    used += cost;
  }

  const text = included
    .map((c, i) => {
      const ref = c.source_reference ?? "unknown source";
      return `--- EXCERPT ${i + 1} [source: ${ref}] (relevance ${c.similarity.toFixed(2)}) ---\n${c.text}`;
    })
    .join("\n\n");

  return {
    text,
    chunkIds: included.map((c) => c.id),
    sources: [...new Set(included.map((c) => c.source_reference ?? "unknown"))],
    tokenEstimate: used,
  };
}

export function assemblePriorityContext(priorities: KpsfPriority[]): string {
  if (priorities.length === 0) return "No KPSF priority statements available.";
  return priorities
    .map(
      (p, i) =>
        `${i + 1}. [${p.category}] ${p.text}` +
        (p.similarity != null ? ` (relevance ${p.similarity.toFixed(2)})` : "")
    )
    .join("\n");
}

/**
 * Citation guard: verify that source references the model cites actually
 * exist in the provided context. Returns the list of invalid citations —
 * callers decide whether to strip or flag them.
 */
export function findInvalidCitations(
  citedRefs: string[],
  context: AssembledContext
): string[] {
  const valid = new Set(context.sources);
  return citedRefs.filter((ref) => {
    if (valid.has(ref)) return false;
    // Tolerate "file.pdf, p.12" citing when "file.pdf, p.12" isn't verbatim
    // but the file itself is a known source.
    const file = ref.split(",")[0]?.trim();
    return ![...valid].some((v) => v.startsWith(file));
  });
}
