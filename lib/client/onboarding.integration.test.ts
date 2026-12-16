/**
 * Signup + onboarding against the project's Supabase (npm run test:db).
 * The project requires email confirmation (Auth setting mailer_autoconfirm = false), so a real
 * signUp would send an email. The test therefore creates a confirmed throwaway user with the
 * admin API, then runs the same browser-side functions as the pages: sign in, no business
 * yet, create business (with opening_cash and the current period), record a transaction in
 * another month (period row created), and build the dashboard. Only a signUp that Supabase
 * rejects before sending email (malformed address) is called for real.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_ALERT_CONFIG } from "@/lib/metrics/alerts";
import type { Database } from "@/lib/supabase/database.types";
import { T } from "@/lib/text";
import { buildDashboard } from "./dashboard";
import { createBusiness, createTransaction, listConfirmedForMetrics, loadBusiness, signIn, signUp } from "./data";
import { emptyForm, validateTransaction } from "./transaction-form";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ready = Boolean(URL_ && ANON && SERVICE);
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!ready)("daftar dan buat usaha", { timeout: 60_000 }, () => {
  let admin: SupabaseClient<Database>;
  let userId = "";
  const email = `tera-onb-${randomBytes(4).toString("hex")}@example.com`;
  const password = randomBytes(24).toString("base64url");

  beforeAll(async () => {
    admin = createClient<Database>(URL_, SERVICE, noSession);
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw new Error(created.error.message);
    userId = created.data.user.id;
  });

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it("signUp yang ditolak Supabase memberi pesan umum (tanpa email terkirim)", async () => {
    const client = createClient<Database>(URL_, ANON, noSession);
    const res = await signUp(client, "bukan-email-valid", "rahasia-sekali-123");
    expect(res).toEqual({ ok: false, message: T.signup.failed });
  });

  it("masuk, belum punya usaha, buat usaha, periode dibuat, catat, dasbor", async () => {
    const client = createClient<Database>(URL_, ANON, noSession);
    expect(await signIn(client, email, password)).toEqual({ ok: true, data: null });
    expect(await loadBusiness(client, userId)).toEqual({ ok: true, data: null });

    const created = await createBusiness(client, userId, { name: "Warung Uji Onboarding", openingCash: 750_000 }, "2026-12");
    expect(created).toMatchObject({ ok: true, data: { name: "Warung Uji Onboarding", openingCash: 750_000 } });
    const businessId = created.ok ? created.data.id : "";

    const periods = await client.from("periods").select("period, status").eq("business_id", businessId);
    expect(periods.data).toEqual([{ period: "2026-12", status: "open" }]);

    // RLS: a business cannot be created for another user id.
    const forged = await client.from("businesses").insert({ owner_id: "00000000-0000-4000-8000-000000000000", name: "Palsu" });
    expect(forged.error).not.toBeNull();

    const draft = validateTransaction({ ...emptyForm("2026-11-10"), item: "Kopi", amount: "120.000", quantity: "1", channel: "qris" }, "2026-12-07");
    if (!draft.ok) throw new Error("draf tidak valid");
    expect((await createTransaction(client, businessId, draft.draft)).ok).toBe(true);
    const nov = await client.from("periods").select("status").eq("business_id", businessId).eq("period", "2026-11").single();
    expect(nov.data?.status).toBe("open");
    // Second transaction in the same month: the existing period is left as it is.
    expect((await createTransaction(client, businessId, draft.draft)).ok).toBe(true);

    const rows = await listConfirmedForMetrics(client, businessId, "2026-12-07");
    if (!rows.ok) throw new Error(rows.message);
    const d = buildDashboard(rows.data, 750_000, "2026-11", "2026-12-07", DEFAULT_ALERT_CONFIG);
    expect(d.summary.totals.totalIn).toBe(240_000);
    expect(d.summary.cash.closing).toBe(990_000);
    expect(d.channels.find((c) => c.channel === "qris")?.totalIn).toBe(240_000);
  });
});
