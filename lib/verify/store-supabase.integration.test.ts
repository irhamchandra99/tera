/**
 * SupabaseVerifyStore against the project database (npm run test:db): reads a report by doc_id
 * and returns only the allowed columns. The business profile appears only when public_profile
 * is on, and never with NIB, address, or coordinates (TASKS langkah B3). Throwaway user, deleted
 * at the end (cascade).
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { PUBLIC_KEYS, PUBLIC_PROFILE_KEYS, PublicVerifier } from "./service";
import { SupabaseVerifyStore } from "./store-supabase";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ready = Boolean(URL_ && SERVICE);

describe.skipIf(!ready)("SupabaseVerifyStore", { timeout: 60_000 }, () => {
  let admin: SupabaseClient<Database>;
  let userId = "";
  let businessId = "";
  const docId = `TERA-${randomBytes(4).toString("hex").toUpperCase()}`;

  beforeAll(async () => {
    admin = createClient<Database>(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
    const created = await admin.auth.admin.createUser({
      email: `tera-verify-${randomBytes(4).toString("hex")}@example.com`,
      password: randomBytes(24).toString("base64url"),
      email_confirm: true,
    });
    if (created.error) throw new Error(created.error.message);
    userId = created.data.user.id;
    // Full profile, but private (public_profile defaults to false).
    const biz = await admin
      .from("businesses")
      .insert({
        owner_id: userId,
        name: "Usaha Rahasia Uji",
        business_type: "jasa",
        description: "Deskripsi uji",
        city: "Sleman",
        province: "DI Yogyakarta",
        address: "Jl. Rahasia No. 9",
        latitude: -7.7123,
        longitude: 110.4123,
        nib: "0000000000777",
        phone: "+620000000777",
        public_email: "rahasia@example.com",
        instagram: "usaha.rahasia",
        website: "https://example.com/rahasia",
      })
      .select("id")
      .single();
    if (biz.error) throw new Error(biz.error.message);
    businessId = biz.data.id;
    const rep = await admin.from("reports").insert({
      doc_id: docId,
      business_id: biz.data.id,
      kind: "monthly",
      period: "2026-01",
      status: "sealed",
      sealed_at: "2026-02-01T00:00:00Z",
      data_hash: "a".repeat(64),
      file_hash: "b".repeat(64),
      file_path: `${biz.data.id}/${docId}.pdf`,
      tx_hash: `0x${"1".repeat(64)}`,
    });
    if (rep.error) throw new Error(rep.error.message);
  });

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it("mengembalikan kolom yang diizinkan saja", async () => {
    const row = await new SupabaseVerifyStore(admin).findByDocId(docId);
    expect(row).toEqual({
      docId,
      kind: "monthly",
      period: "2026-01",
      status: "sealed",
      coveredUntil: null,
      dataHash: "a".repeat(64),
      fileHash: "b".repeat(64),
      txHash: `0x${"1".repeat(64)}`,
      sealMode: "contract",
      sealedAt: expect.stringMatching(/^2026-02-01/),
      publicProfile: null,
    });
    const text = JSON.stringify(row);
    for (const s of ["Usaha Rahasia Uji", "Sleman", "rahasia@example.com", "0000000000777", "Jl. Rahasia", "-7.7123", businessId]) expect(text).not.toContain(s);
    expect(await new SupabaseVerifyStore(admin).findByDocId("TERA-ZZZZZZZZ")).toBeNull();
  });

  it("profil publik hidup: kolom publik saja; NIB, alamat, dan koordinat tidak dibaca", async () => {
    const on = await admin.from("businesses").update({ public_profile: true }).eq("id", businessId);
    if (on.error) throw new Error(on.error.message);
    try {
      const row = await new SupabaseVerifyStore(admin).findByDocId(docId);
      expect(row?.publicProfile).toEqual({
        businessName: "Usaha Rahasia Uji",
        businessType: "jasa",
        city: "Sleman",
        province: "DI Yogyakarta",
        description: "Deskripsi uji",
        phone: "+620000000777",
        publicEmail: "rahasia@example.com",
        instagram: "usaha.rahasia",
        website: "https://example.com/rahasia",
        hasLocation: true,
      });
      const text = JSON.stringify(row);
      for (const s of ["0000000000777", "Jl. Rahasia", "-7.7123", "110.4123", businessId]) expect(text).not.toContain(s);

      // Through the verifier: only PUBLIC_KEYS and PUBLIC_PROFILE_KEYS reach the answer.
      const chain = {
        config: { contractAddress: null },
        readContractSeal: async () => ({ dataHash: "a".repeat(64), fileHash: "b".repeat(64), sealedAt: 1n }),
      } as never;
      const answer = await new PublicVerifier({ store: new SupabaseVerifyStore(admin), chain }).verify(docId);
      for (const key of Object.keys(answer)) expect(PUBLIC_KEYS).toContain(key);
      for (const key of Object.keys(answer.publicProfile ?? {})) expect(PUBLIC_PROFILE_KEYS).toContain(key);
      expect(answer.publicProfile?.businessName).toBe("Usaha Rahasia Uji");
    } finally {
      await admin.from("businesses").update({ public_profile: false }).eq("id", businessId);
    }
    expect((await new SupabaseVerifyStore(admin).findByDocId(docId))?.publicProfile).toBeNull();
  });
});
