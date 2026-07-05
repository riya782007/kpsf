import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type {
  Evaluation,
  Grantee,
  GranteeDocument,
  GranteeWithEvaluation,
} from "@/lib/types";

/**
 * Data-access layer for grantees. Pages and API routes go through these
 * helpers, never raw queries — one place to evolve the schema access.
 */

export async function listGranteesWithEvaluations(): Promise<
  GranteeWithEvaluation[]
> {
  const db = supabaseAdmin();

  const { data: grantees, error } = await db
    .from("grantees")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to list grantees: ${error.message}`);
  if (!grantees || grantees.length === 0) return [];

  const ids = grantees.map((g) => g.id);

  const [{ data: evals }, { data: docs }] = await Promise.all([
    db
      .from("evaluations")
      .select("*")
      .in("grantee_id", ids)
      .order("created_at", { ascending: false }),
    db.from("documents").select("id, grantee_id").in("grantee_id", ids),
  ]);

  const latestByGrantee = new Map<string, Evaluation>();
  for (const e of (evals ?? []) as Evaluation[]) {
    if (!latestByGrantee.has(e.grantee_id)) latestByGrantee.set(e.grantee_id, e);
  }

  const docCounts = new Map<string, number>();
  for (const d of docs ?? []) {
    docCounts.set(d.grantee_id, (docCounts.get(d.grantee_id) ?? 0) + 1);
  }

  return (grantees as Grantee[]).map((g) => ({
    ...g,
    latest_evaluation: latestByGrantee.get(g.id) ?? null,
    document_count: docCounts.get(g.id) ?? 0,
  }));
}

export async function getGrantee(id: string): Promise<Grantee | null> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("grantees")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Failed to load grantee: ${error.message}`);
  return data as Grantee | null;
}

export async function getLatestEvaluation(
  granteeId: string
): Promise<Evaluation | null> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("evaluations")
    .select("*")
    .eq("grantee_id", granteeId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Failed to load evaluation: ${error.message}`);
  return data as Evaluation | null;
}

export async function listDocuments(
  granteeId: string
): Promise<GranteeDocument[]> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("documents")
    .select("id, grantee_id, filename, document_type, page_count, status, error_message, metadata, created_at, raw_text")
    .eq("grantee_id", granteeId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Failed to list documents: ${error.message}`);
  return (data ?? []) as GranteeDocument[];
}
