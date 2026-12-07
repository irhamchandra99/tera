/**
 * Supabase client for the browser. Uses only the public URL and anon key; every query runs
 * as the signed-in user, so Row Level Security decides what is visible (CLAUDE.md rules 6, 7).
 * Never import server modules (service role, pg) from browser code.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

let client: SupabaseClient<Database> | null = null;

export function browserClient(): SupabaseClient<Database> {
  if (client) return client;
  // Literal process.env references so Next.js inlines the public values at build time.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error("NEXT_PUBLIC_SUPABASE_URL atau NEXT_PUBLIC_SUPABASE_ANON_KEY belum diisi.");
  client = createClient<Database>(url, anon, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  return client;
}
