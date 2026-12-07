/**
 * PDF download route against the project's Supabase (npm run test:db): real tokens, real
 * Storage, real Postgres store. Two throwaway users; reports and files removed at the end.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REPORTS_BUCKET } from "@/lib/seal/files-supabase";
import type { Database } from "@/lib/supabase/database.types";
import { closePool } from "@/lib/supabase/pg";
import { handlePdfDownload } from "./download";
import { productionDownloadDeps } from "./server";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ready = Boolean(URL_ && ANON && SERVICE && process.env.DATABASE_URL);
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!ready)("unduh PDF dari Storage", { timeout: 60_000 }, () => {
  let admin: SupabaseClient<Database>;
  const users: { id: string; token: string; businessId: string }[] = [];
  const files: string[] = [];
  const pdf = new TextEncoder().encode(`%PDF-1.7 tera uji ${randomBytes(4).toString("hex")}`);

  async function user(label: string) {
    const email = `tera-dl-${label}-${randomBytes(4).toString("hex")}@example.com`;
    const password = randomBytes(24).toString("base64url");
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw new Error(created.error.message);
    const biz = await admin.from("businesses").insert({ owner_id: created.data.user.id, name: `Usaha ${label}` }).select("id").single();
    if (biz.error) throw new Error(biz.error.message);
    const client = createClient<Database>(URL_, ANON, noSession);
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error || !signIn.data.session) throw new Error("login gagal");
    const u = { id: created.data.user.id, token: signIn.data.session.access_token, businessId: biz.data.id };
    users.push(u);
    return u;
  }

  async function addReport(businessId: string, period: string, status: "sealed" | "pending") {
    const docId = `TERA-${randomBytes(4).toString("hex").toUpperCase()}`;
    const path = `${businessId}/${docId}.pdf`;
    if (status === "sealed") {
      const up = await admin.storage.from(REPORTS_BUCKET).upload(path, pdf, { contentType: "application/pdf" });
      if (up.error) throw new Error(up.error.message);
      files.push(path);
    }
    const row =
      status === "sealed"
        ? { data_hash: "a".repeat(64), file_hash: "b".repeat(64), file_path: path, tx_hash: `0x${"1".repeat(64)}`, sealed_at: new Date().toISOString() }
        : {};
    const ins = await admin.from("reports").insert({ doc_id: docId, business_id: businessId, kind: "monthly", period, status, ...row });
    if (ins.error) throw new Error(ins.error.message);
    return docId;
  }

  const get = (token: string | null, period: string) =>
    handlePdfDownload(
      new Request(`http://localhost/api/reports/${period}/pdf`, { headers: token ? { authorization: `Bearer ${token}` } : {} }),
      period,
      productionDownloadDeps(),
    );

  let a: { id: string; token: string; businessId: string };
  let b: { id: string; token: string; businessId: string };
  let docA = "";

  beforeAll(async () => {
    admin = createClient<Database>(URL_, SERVICE, noSession);
    a = await user("a");
    b = await user("b");
    docA = await addReport(a.businessId, "2025-01", "sealed");
    await addReport(a.businessId, "2025-02", "pending");
  });

  afterAll(async () => {
    if (files.length) await admin.storage.from(REPORTS_BUCKET).remove(files);
    for (const u of users) await admin.auth.admin.deleteUser(u.id);
    await closePool();
  });

  it("ditolak tanpa login", async () => {
    expect((await get(null, "2025-01")).status).toBe(401);
  });

  it("berhasil untuk milik sendiri yang sealed: byte sama dengan yang tersimpan", async () => {
    const res = await get(a.token, "2025-01");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain(`${docA}.pdf`);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(pdf);
  });

  it("ditolak untuk laporan pending dan laporan milik orang lain, dengan jawaban yang sama", async () => {
    const pending = await get(a.token, "2025-02");
    const others = await get(b.token, "2025-01");
    expect(pending.status).toBe(404);
    expect(others.status).toBe(404);
    expect(await pending.text()).toBe(await others.text());
  });
});
