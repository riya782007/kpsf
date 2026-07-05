import { NextResponse } from "next/server";
import { buildLeaderboard } from "@/lib/data/rank";

export const runtime = "nodejs";

/**
 * GET /api/rank — leaderboard of evaluated NGOs.
 * Combines evaluation scores (incl. semantic alignment composite) with
 * deterministic financial flags. No AI calls — instant.
 */
export async function GET() {
  try {
    const leaderboard = await buildLeaderboard();
    return NextResponse.json({ count: leaderboard.length, leaderboard });
  } catch (e) {
    console.error("Ranking failed:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Ranking failed." },
      { status: 500 }
    );
  }
}
