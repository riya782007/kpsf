import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "@/lib/config";
import type {
  CompletionRequest,
  CompletionResponse,
  ModelProvider,
} from "./provider";

/**
 * Claude adapter for the ModelProvider interface.
 */
export class ClaudeProvider implements ModelProvider {
  readonly name = "anthropic";
  private client: Anthropic | null = null;

  private getClient(): Anthropic {
    if (!this.client) {
      this.client = new Anthropic({ apiKey: config.ai.anthropicApiKey });
    }
    return this.client;
  }

  async complete(req: CompletionRequest): Promise<CompletionResponse> {
    const client = this.getClient();

    const system = req.jsonMode
      ? `${req.system}\n\nCRITICAL: Respond with a single valid JSON object only. No prose, no markdown fences.`
      : req.system;

    const messages: Anthropic.MessageParam[] = [
      { role: "user", content: req.user },
    ];

    // Prefill "{" in JSON mode — a reliable way to force Claude straight
    // into a JSON object with no preamble.
    if (req.jsonMode) {
      messages.push({ role: "assistant", content: "{" });
    }

    const response = await client.messages.create({
      model: config.ai.model,
      max_tokens: req.maxTokens ?? 4096,
      temperature: req.temperature ?? 0.2,
      system,
      messages,
    });

    const block = response.content.find(
      (b: Anthropic.ContentBlock) => b.type === "text"
    );
    let text = block && block.type === "text" ? block.text : "";
    if (req.jsonMode) text = "{" + text;

    return {
      text,
      model: response.model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
  }
}
