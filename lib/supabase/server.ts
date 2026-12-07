/**
 * Server-side Supabase access (CLAUDE.md rule 6): service-role client and the user behind
 * a request. Never import this from client components.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

let service: SupabaseClient<Database> | null = null;

/** Service-role client. Bypasses RLS: callers must check ownership themselves. */
export function serviceClient(): SupabaseClient<Database> {
  if (service) return service;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diisi.");
  service = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return service;
}

/**
 * The signed-in user of a request, from `Authorization: Bearer <access token>`.
 * The token is checked by Supabase Auth on every call (no local trust).
 */
export async function getRequestUser(request: Request): Promise<{ id: string } | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match?.[1]) return null;
  const { data, error } = await serviceClient().auth.getUser(match[1]);
  if (error || !data.user) return null;
  return { id: data.user.id };
}
