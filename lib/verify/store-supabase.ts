/** Reads one report by doc_id with the service role (server only). Selects allowed columns only. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { VerifyRow, VerifyStore } from "./service";

export class SupabaseVerifyStore implements VerifyStore {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async findByDocId(docId: string): Promise<VerifyRow | null> {
    const { data, error } = await this.client
      .from("reports")
      .select("doc_id, kind, period, status, covered_until, data_hash, file_hash, tx_hash, seal_mode, sealed_at")
      .eq("doc_id", docId)
      .maybeSingle();
    if (error) throw new Error("reports tidak bisa dibaca.");
    if (!data) return null;
    return {
      docId: data.doc_id,
      kind: data.kind,
      period: data.period,
      status: data.status,
      coveredUntil: data.covered_until,
      dataHash: data.data_hash,
      fileHash: data.file_hash,
      txHash: data.tx_hash,
      sealMode: data.seal_mode,
      sealedAt: data.sealed_at,
    };
  }
}
