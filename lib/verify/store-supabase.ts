/**
 * Reads one report by doc_id with the service role (server only). Selects allowed columns only.
 * The business profile is read only when public_profile = true, and only the public columns:
 * nib, address, latitude, and longitude are never selected (coordinates become a yes/no flag).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { PublicBusinessProfile, VerifyRow, VerifyStore } from "./service";

export class SupabaseVerifyStore implements VerifyStore {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async findByDocId(docId: string): Promise<VerifyRow | null> {
    const { data, error } = await this.client
      .from("reports")
      .select("doc_id, business_id, kind, period, status, covered_until, data_hash, file_hash, tx_hash, seal_mode, sealed_at")
      .eq("doc_id", docId)
      .maybeSingle();
    if (error) throw new Error("reports tidak bisa dibaca.");
    if (!data) return null;
    // business_id is used for the profile lookup only and is not returned.
    const publicProfile = await this.findPublicProfile(data.business_id);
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
      publicProfile,
    };
  }

  /** Public profile of a business, or null when it is private or cannot be read. */
  private async findPublicProfile(businessId: string): Promise<PublicBusinessProfile | null> {
    const { data, error } = await this.client
      .from("businesses")
      .select("name, business_type, city, province, description, phone, public_email, instagram, website, has_location:latitude")
      .eq("id", businessId)
      .eq("public_profile", true)
      .maybeSingle();
    // A profile problem must not break verification: fall back to the private answer.
    if (error || !data) return null;
    return {
      businessName: data.name,
      businessType: data.business_type,
      city: data.city,
      province: data.province,
      description: data.description,
      phone: data.phone,
      publicEmail: data.public_email,
      instagram: data.instagram,
      website: data.website,
      hasLocation: data.has_location !== null,
    };
  }
}
