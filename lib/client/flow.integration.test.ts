/**
 * Frontend data flow against the project's Supabase (npm run test:db): sign in with the anon
 * client, record a transaction, list the month, and see trigger errors as plain messages.
 * Uses the same lib/client functions the pages use. Throwaway users, deleted at the end.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { T } from "@/lib/text";
import {
  createTransaction,
  deleteTransaction,
  listMonthTransactions,
  loadBusiness,
  loadMonthLock,
  signIn,
  signOut,
  updateTransaction,
} from "./data";
import { validateTransaction, emptyForm } from "./transaction-form";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ready = Boolean(URL_ && ANON && SERVICE);
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!ready)("alur frontend: masuk, catat, daftar", { timeout: 60_000 }, () => {
  let admin: SupabaseClient<Database>;
  const users: string[] = [];
  let email = "";
  let password = "";
  let otherBusinessId = "";

  beforeAll(async () => {
    admin = createClient<Database>(URL_, SERVICE, noSession);
    async function makeUser(label: string) {
      const e = `tera-fe-${label}-${randomBytes(4).toString("hex")}@example.com`;
      const p = randomBytes(24).toString("base64url");
      const created = await admin.auth.admin.createUser({ email: e, password: p, email_confirm: true });
      if (created.error) throw new Error(created.error.message);
      users.push(created.data.user.id);
      const biz = await admin.from("businesses").insert({ owner_id: created.data.user.id, name: `Usaha FE ${label}` }).select("id").single();
      if (biz.error) throw new Error(biz.error.message);
      return { email: e, password: p, businessId: biz.data.id };
    }
    const a = await makeUser("a");
    email = a.email;
    password = a.password;
    otherBusinessId = (await makeUser("b")).businessId;
  });

  afterAll(async () => {
    for (const id of users) await admin.auth.admin.deleteUser(id);
  });

  it("login gagal memberi pesan yang sama untuk email terdaftar dan tidak terdaftar", async () => {
    const client = createClient<Database>(URL_, ANON, noSession);
    const wrongPassword = await signIn(client, email, "salah-sekali-123");
    const unknownEmail = await signIn(client, `tidak-ada-${randomBytes(4).toString("hex")}@example.com`, "salah-sekali-123");
    expect(wrongPassword).toEqual({ ok: false, message: T.login.failed });
    expect(unknownEmail).toEqual(wrongPassword);
  });

  it("masuk, catat, daftar, ubah, hapus; created_at dan source dari server", async () => {
    const client = createClient<Database>(URL_, ANON, noSession);
    expect(await signIn(client, email, password)).toEqual({ ok: true, data: null });
    const { data: userData } = await client.auth.getUser();
    const userId = userData.user?.id as string;

    const biz = await loadBusiness(client, userId);
    expect(biz.ok && biz.data?.name).toBe("Usaha FE a");
    const businessId = biz.ok && biz.data ? biz.data.id : "";

    const draft = validateTransaction({ ...emptyForm("2026-10-05"), item: "  Kopi   susu ", amount: "18.000", quantity: "2", channel: "qris" }, "2026-12-07");
    if (!draft.ok) throw new Error("draf tidak valid");
    const created = await createTransaction(client, businessId, draft.draft);
    expect(created.ok).toBe(true);

    const list = await listMonthTransactions(client, businessId, "2026-10");
    expect(list.ok).toBe(true);
    const row = list.ok ? list.data[0] : undefined;
    expect(row).toMatchObject({ item: "Kopi susu", amount: 18000, quantity: 2, channel: "qris", type: "in", source: "manual", status: "confirmed" });
    expect(Date.now() - Date.parse(row?.created_at ?? "")).toBeLessThan(5 * 60_000);
    expect(await loadMonthLock(client, businessId, "2026-10")).toEqual({ ok: true, data: "open" });

    const edited = validateTransaction({ ...emptyForm("2026-10-06"), item: "Kopi susu", amount: "20000", quantity: "1", type: "in" }, "2026-12-07");
    if (!edited.ok) throw new Error("draf tidak valid");
    expect(await updateTransaction(client, row?.id as string, edited.draft)).toEqual({ ok: true, data: null });
    expect(await deleteTransaction(client, row?.id as string)).toEqual({ ok: true, data: null });
    const after = await listMonthTransactions(client, businessId, "2026-10");
    expect(after.ok && after.data).toHaveLength(0);

    await signOut(client);
  });

  it("bulan tersegel: tampil terkunci dan penulisan ditolak dengan pesan sederhana", async () => {
    const client = createClient<Database>(URL_, ANON, noSession);
    await signIn(client, email, password);
    const { data: userData } = await client.auth.getUser();
    const biz = await loadBusiness(client, userData.user?.id as string);
    const businessId = biz.ok && biz.data ? biz.data.id : "";

    const sealed = await admin
      .from("periods")
      .insert({ business_id: businessId, period: "2026-04", status: "sealed", sealed_at: new Date().toISOString() });
    expect(sealed.error).toBeNull();
    expect(await loadMonthLock(client, businessId, "2026-04")).toEqual({ ok: true, data: "sealed" });

    const draft = validateTransaction({ ...emptyForm("2026-04-10"), item: "Telat", amount: "1000", quantity: "1" }, "2026-12-07");
    if (!draft.ok) throw new Error("draf tidak valid");
    expect(await createTransaction(client, businessId, draft.draft)).toEqual({ ok: false, message: T.errors.periodSealed });
  });

  it("ID usaha orang lain ditolak RLS meski dikirim dari klien", async () => {
    const client = createClient<Database>(URL_, ANON, noSession);
    await signIn(client, email, password);
    const draft = validateTransaction({ ...emptyForm("2026-10-07"), item: "Coba", amount: "1000", quantity: "1" }, "2026-12-07");
    if (!draft.ok) throw new Error("draf tidak valid");
    expect(await createTransaction(client, otherBusinessId, draft.draft)).toEqual({ ok: false, message: T.errors.permission });
    const peek = await listMonthTransactions(client, otherBusinessId, "2026-10");
    expect(peek.ok && peek.data).toHaveLength(0);
  });
});
