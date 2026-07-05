import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";

/**
 * Server-side Supabase client using the service-role key.
 *
 * WHY service-role: the MVP is an internal tool — all reads/writes happen in
 * API routes and server components. RLS is enabled on every table with no
 * public policies, so the anon key exposes nothing; the service key is the
 * single, server-only path to data. Auth-based policies can be layered in
 * later without changing call sites.
 */
let _client: SupabaseClient | null = null;

export function supabaseAdmin(): SupabaseClient {
  if (!_client) {
    _client = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return _client;
}
