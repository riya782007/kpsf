import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * GET /api/health — verifies env config and Supabase connectivity.
 * Useful during setup: visit /api/health after filling .env.local.
 */
export async function GET() {
  const checks: Record<string, string> = {};

  try {
    const db = supabaseAdmin();
    const { error, count } = await db
      .from("grantees")
      .select("id", { count: "exact", head: true });
    checks.supabase = error ? `error: ${error.message}` : `ok (${count ?? 0} grantees)`;
  } catch (e) {
    checks.supabase = `error: ${e instanceof Error ? e.message : String(e)}`;
  }

  const aiProvider = process.env.AI_PROVIDER ?? "anthropic";
  checks.ai_provider = aiProvider;
  checks.ai_key =
    aiProvider === "gemini"
      ? process.env.GEMINI_API_KEY
        ? "set (GEMINI_API_KEY)"
        : "missing GEMINI_API_KEY"
      : process.env.ANTHROPIC_API_KEY
        ? "set (ANTHROPIC_API_KEY)"
        : "missing ANTHROPIC_API_KEY";
  checks.embedding_provider = process.env.EMBEDDING_PROVIDER ?? "openai (default)";

  const healthy = checks.supabase.startsWith("ok");
  return NextResponse.json(
    { status: healthy ? "healthy" : "degraded", checks },
    { status: healthy ? 200 : 500 }
  );
}
