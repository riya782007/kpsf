import "server-only";
import { config } from "@/lib/config";

/**
 * Embedding service layer — provider-agnostic.
 * Supports OpenAI and Voyage via plain fetch (no extra SDK dependencies).
 *
 * NOTE: embedding dimensions must match vector(N) in the DB migration.
 * text-embedding-3-small → 1536 (default). voyage-3-lite → 512.
 */

export interface EmbeddingProvider {
  readonly name: string;
  embed(texts: string[]): Promise<number[][]>;
}

class OpenAIEmbeddings implements EmbeddingProvider {
  readonly name = "openai";

  async embed(texts: string[]): Promise<number[][]> {
    const res = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.embeddings.openaiApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.embeddings.model,
        input: texts,
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI embeddings failed (${res.status}): ${await res.text()}`);
    }
    const json = (await res.json()) as {
      data: { index: number; embedding: number[] }[];
    };
    return json.data
      .sort((a, b) => a.index - b.index)
      .map((d) => d.embedding);
  }
}

class VoyageEmbeddings implements EmbeddingProvider {
  readonly name = "voyage";

  async embed(texts: string[]): Promise<number[][]> {
    const res = await fetch("https://api.voyageai.com/v1/embeddings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.embeddings.voyageApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.embeddings.model,
        input: texts,
      }),
    });
    if (!res.ok) {
      throw new Error(`Voyage embeddings failed (${res.status}): ${await res.text()}`);
    }
    const json = (await res.json()) as {
      data: { index: number; embedding: number[] }[];
    };
    return json.data
      .sort((a, b) => a.index - b.index)
      .map((d) => d.embedding);
  }
}

class GeminiEmbeddings implements EmbeddingProvider {
  readonly name = "gemini";

  /**
   * Google Gemini embeddings (generous free tier, no credit card).
   * gemini-embedding-001 natively outputs 3072 dims; we request 1536 via
   * outputDimensionality to match the DB schema. Truncated outputs are NOT
   * pre-normalised by this model, so we L2-normalise manually — required
   * for cosine similarity to be meaningful.
   */
  async embed(texts: string[]): Promise<number[][]> {
    const model = config.embeddings.model; // e.g. "gemini-embedding-001"
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents` +
      `?key=${config.embeddings.geminiApiKey}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: texts.map((text) => ({
          model: `models/${model}`,
          content: { parts: [{ text }] },
          outputDimensionality: config.embeddings.dimensions,
        })),
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini embeddings failed (${res.status}): ${await res.text()}`);
    }
    const json = (await res.json()) as {
      embeddings: { values: number[] }[];
    };
    return json.embeddings.map((e) => l2Normalize(e.values));
  }
}

function l2Normalize(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return norm === 0 ? v : v.map((x) => x / norm);
}

let _provider: EmbeddingProvider | null = null;

export function getEmbeddingProvider(): EmbeddingProvider {
  if (!_provider) {
    _provider =
      config.embeddings.provider === "voyage"
        ? new VoyageEmbeddings()
        : config.embeddings.provider === "gemini"
          ? new GeminiEmbeddings()
          : new OpenAIEmbeddings();
  }
  return _provider;
}

/** Convenience: embed a single query string. */
export async function embedQuery(text: string): Promise<number[]> {
  const [embedding] = await getEmbeddingProvider().embed([text]);
  return embedding;
}

/** Embed many texts in batches to respect API payload limits. */
export async function embedBatch(
  texts: string[],
  batchSize = 64
): Promise<number[][]> {
  const provider = getEmbeddingProvider();
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    out.push(...(await provider.embed(batch)));
  }
  return out;
}
