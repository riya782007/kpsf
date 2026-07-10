/**
 * Centralised, validated environment configuration.
 * Fail fast with a clear message instead of cryptic runtime errors mid-demo.
 */

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. ` +
        `Copy .env.example to .env.local and fill it in.`
    );
  }
  return value;
}

function optional(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

export const config = {
  supabase: {
    get url() {
      return required("NEXT_PUBLIC_SUPABASE_URL");
    },
    get anonKey() {
      return required("NEXT_PUBLIC_SUPABASE_ANON_KEY");
    },
    get serviceRoleKey() {
      return required("SUPABASE_SERVICE_ROLE_KEY");
    },
  },
  ai: {
    get provider() {
      return optional("AI_PROVIDER", "anthropic") as "anthropic" | "gemini";
    },
    get anthropicApiKey() {
      return required("ANTHROPIC_API_KEY");
    },
    get geminiApiKey() {
      return required("GEMINI_API_KEY");
    },
    get model() {
      const fallback =
        this.provider === "gemini" ? "gemini-2.5-flash" : "claude-sonnet-4-5";
      return optional("AI_MODEL", fallback);
    },
  },
  embeddings: {
    get provider() {
      return optional("EMBEDDING_PROVIDER", "openai") as
        | "openai"
        | "voyage"
        | "gemini";
    },
    get model() {
      return optional("EMBEDDING_MODEL", "text-embedding-3-small");
    },
    get openaiApiKey() {
      return required("OPENAI_API_KEY");
    },
    get voyageApiKey() {
      return required("VOYAGE_API_KEY");
    },
    get geminiApiKey() {
      return required("GEMINI_API_KEY");
    },
    /** Must match vector(N) in the migration. */
    get dimensions() {
      return Number(optional("EMBEDDING_DIMENSIONS", "1536"));
    },
  },
} as const;
