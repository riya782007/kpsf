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

  checks.anthropic_key = process.env.ANTHROPIC_API_KEY ? "set" : "missing";
  checks.embedding_provider = process.env.EMBEDDING_PROVIDER ?? "openai (default)";

  const healthy = checks.supabase.startsWith("ok");
  return NextResponse.json(
    { status: healthy ? "healthy" : "degraded", checks },
    { status: healthy ? 200 : 500 }
  );
}
