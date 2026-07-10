import "server-only";
import { config } from "@/lib/config";
import type {
  CompletionRequest,
  CompletionResponse,
  ModelProvider,
} from "./provider";

/**
 * Google Gemini adapter for the ModelProvider interface.
 * Free tier (no credit card): gemini-2.5-flash — ideal for the MVP.
 *
 * JSON mode uses Gemini's native responseMimeType: "application/json",
 * which guarantees a parseable JSON body without prompt tricks.
 */
export class GeminiProvider implements ModelProvider {
  readonly name = "gemini";

  async complete(req: CompletionRequest): Promise<CompletionResponse> {
    const model = config.ai.model; // e.g. "gemini-2.5-flash"
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent` +
      `?key=${config.ai.geminiApiKey}`;

    const generationConfig: Record<string, unknown> = {
      maxOutputTokens: req.maxTokens ?? 4096,
      temperature: req.temperature ?? 0.2,
    };
    if (req.jsonMode) {
      generationConfig.responseMimeType = "application/json";
    }
    // 2.5-series models "think" by default, consuming output tokens and
    // adding latency. Disable for this structured-extraction workload.
    if (model.includes("2.5")) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: req.system }] },
        contents: [{ role: "user", parts: [{ text: req.user }] }],
        generationConfig,
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini completion failed (${res.status}): ${await res.text()}`);
    }

    const json = (await res.json()) as {
      candidates?: {
        content?: { parts?: { text?: string }[] };
        finishReason?: string;
      }[];
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
    };

    const candidate = json.candidates?.[0];
    const text = (candidate?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("");
    if (!text) {
      throw new Error(
        `Gemini returned no text (finishReason: ${candidate?.finishReason ?? "unknown"}).`
      );
    }
    if (candidate?.finishReason === "MAX_TOKENS") {
      throw new Error(
        "Gemini response was truncated at the token limit (MAX_TOKENS) — output would be invalid JSON."
      );
    }

    return {
      text,
      model,
      inputTokens: json.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }
}
