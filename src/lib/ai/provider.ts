/**
 * Model-provider abstraction.
 *
 * The rest of the codebase depends only on this interface — never on the
 * Anthropic SDK directly. Swapping Claude for another provider means writing
 * one new adapter and changing one line in getModelProvider().
 */

export interface CompletionRequest {
  system: string;
  user: string;
  /** Force strict JSON output — adapters enforce this per provider. */
  jsonMode?: boolean;
  maxTokens?: number;
  temperature?: number;
}

export interface CompletionResponse {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface ModelProvider {
  readonly name: string;
  complete(req: CompletionRequest): Promise<CompletionResponse>;
}

import { ClaudeProvider } from "./claude";
import { GeminiProvider } from "./gemini";
import { config } from "@/lib/config";

let _provider: ModelProvider | null = null;

export function getModelProvider(): ModelProvider {
  if (!_provider) {
    // Single switch point — set AI_PROVIDER env to change.
    _provider =
      config.ai.provider === "gemini"
        ? new GeminiProvider()
        : new ClaudeProvider();
  }
  return _provider;
}

/**
 * Parse a model response expected to be JSON. Tolerates markdown code fences
 * (some models wrap JSON despite instructions) but nothing else.
 */
export function parseJsonResponse<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error(
      `Model returned invalid JSON (first 200 chars): ${cleaned.slice(0, 200)}`
    );
  }
}
