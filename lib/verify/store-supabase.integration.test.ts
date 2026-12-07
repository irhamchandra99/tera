/**
 * SupabaseVerifyStore against the project database (npm run test:db): reads a report by doc_id
 * and returns only the allowed columns. Throwaway user, deleted at the end (cascade).
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { SupabaseVerifyStore } from "./store-supabase";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ready = Boolean(URL_ && SERVICE);

describe.skipIf(!ready)("SupabaseVerifyStore", { timeout: 60_000 }, () => {
  let admin: SupabaseClient<Database>;
  let userId = "";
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
    const biz = await admin.from("businesses").insert({ owner_id: userId, name: "Usaha Rahasia Uji" }).select("id").single();
    if (biz.error) throw new Error(biz.error.message);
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
    });
    expect(JSON.stringify(row)).not.toContain("Usaha Rahasia Uji");
    expect(await new SupabaseVerifyStore(admin).findByDocId("TERA-ZZZZZZZZ")).toBeNull();
  });
});
