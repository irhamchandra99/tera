/**
 * Bearer auth against the real Supabase Auth (npm run test:db): the token is validated on the
 * server by supabase.auth.getUser, never trusted from its own claims. Also checks that a
 * signed-in user can only reach their own business through the seal route.
 * Throwaway users, deleted at the end.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "./database.types";
import { closePool } from "./pg";
import { getRequestUser } from "./server";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ready = Boolean(URL_ && ANON && SERVICE && process.env.DATABASE_URL);
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

function b64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

const bearer = (token: string) =>
  new Request("http://localhost/api/reports/2026-10/seal", { method: "POST", headers: { authorization: `Bearer ${token}` } });

describe.skipIf(!ready)("auth Bearer lewat Supabase Auth", { timeout: 60_000 }, () => {
  let admin: SupabaseClient<Database>;
  const users: { id: string; token: string; businessId: string }[] = [];

  async function signUp(label: string, withBusiness: boolean) {
    const email = `tera-auth-${label}-${randomBytes(4).toString("hex")}@example.com`;
    const password = randomBytes(24).toString("base64url");
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw new Error(created.error.message);
    const client = createClient<Database>(URL_, ANON, noSession);
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error || !signIn.data.session) throw new Error(signIn.error?.message ?? "no session");
    let businessId = "";
    if (withBusiness) {
      const biz = await admin.from("businesses").insert({ owner_id: created.data.user.id, name: `Usaha ${label}` }).select("id").single();
      if (biz.error) throw new Error(biz.error.message);
      businessId = biz.data.id;
    }
    const user = { id: created.data.user.id, token: signIn.data.session.access_token, businessId };
    users.push(user);
    return user;
  }

  beforeAll(async () => {
    admin = createClient<Database>(URL_, SERVICE, noSession);
  });

  afterAll(async () => {
    for (const u of users) await admin.auth.admin.deleteUser(u.id);
    await closePool();
  });

  it("token sah dikenali", async () => {
    const a = await signUp("a", true);
    expect(await getRequestUser(bearer(a.token))).toEqual({ id: a.id });
  });

  it("token palsu ditolak: acak, alg none, tanda tangan palsu, isi diubah", async () => {
    const a = users[0] ?? (await signUp("a2", true));
    const claims = { sub: a.id, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 };
    const [header, , signature] = a.token.split(".");
    const tampered = `${header}.${b64url({ ...claims, sub: "00000000-0000-4000-8000-000000000000" })}.${signature}`;
    for (const token of [
      "bukan-token",
      `${b64url({ alg: "none", typ: "JWT" })}.${b64url(claims)}.`,
      `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(claims)}.${Buffer.from("tanda-tangan-palsu").toString("base64url")}`,
      tampered,
    ]) {
      expect(await getRequestUser(bearer(token))).toBeNull();
    }
  });

  it("token kedaluwarsa ditolak (klaim exp lampau)", async () => {
    // A validly signed expired token needs the project's signing key, which tests do not
    // hold. The server must reject a token whose exp is past whatever its signature.
    const a = users[0] ?? (await signUp("a3", true));
    const [header, , signature] = a.token.split(".");
    const payload = JSON.parse(Buffer.from(a.token.split(".")[1] as string, "base64url").toString("utf8")) as Record<string, unknown>;
    const expired = `${header}.${b64url({ ...payload, exp: Math.floor(Date.now() / 1000) - 60 })}.${signature}`;
    expect(await getRequestUser(bearer(expired))).toBeNull();
  });

  it("sesi yang sudah keluar ditolak", async () => {
    const c = await signUp("c", false);
    const out = await admin.auth.admin.signOut(c.token, "global");
    expect(out.error).toBeNull();
    expect(await getRequestUser(bearer(c.token))).toBeNull();
  });

  it("pengguna lain hanya menjangkau usahanya sendiri lewat route segel", async () => {
    const { checkSealEnv, handleSealRequest } = await import("@/lib/seal/server");
    const problems = checkSealEnv(process.env);
    if (problems.length > 0) {
      console.warn(`[auth.integration] env segel belum lengkap; tes route dilewati: ${problems.length} masalah`);
      return;
    }
    const owner = users[0] ?? (await signUp("a4", true));
    const tx = await admin.from("transactions").insert({
      business_id: owner.businessId,
      period: "2026-10",
      trx_date: "2026-10-05",
      type: "in",
      channel: "cash",
      item: "Milik pemilik",
      amount: 1000,
    });
    expect(tx.error).toBeNull();

    // B has a business without transactions: the route works on B's business only, so it
    // answers NO_TRANSACTIONS and never touches A's period. No chain call happens on this path.
    const other = await signUp("b", true);
    const res = await handleSealRequest(bearer(other.token), { kind: "monthly", period: "2026-10" });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("NO_TRANSACTIONS");

    const noBiz = await signUp("d", false);
    const res2 = await handleSealRequest(bearer(noBiz.token), { kind: "monthly", period: "2026-10" });
    expect(res2.status).toBe(404);

    const reports = await admin.from("reports").select("id").eq("business_id", owner.businessId);
    expect(reports.data).toHaveLength(0);
  });
});
