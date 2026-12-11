/**
 * Integration tests against the project database (npm run test:db).
 * Covers SPEC 4.1, 4.2, BR-01, BR-04, BR-12, CLAUDE.md rules 5 and 9, vector V10 (SPEC 11.1), and
 * the business profile of migration 0010 (TASKS langkah B3).
 * Each run creates two throwaway users and deletes them at the end; deleting a user
 * cascades to its business and every child row, including audit_logs.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { canonicalTransactionJson, sha256Hex, type TransactionInput } from "@/lib/hash";
import { V1_TX } from "@/lib/hash/vectors";
import expected from "@/lib/hash/vectors.json";
import { loadProfile, saveProfile } from "@/lib/client/data";
import { EMPTY_PROFILE, validateProfile, type ProfileData } from "@/lib/client/profile-form";
import { PgSealStore } from "@/lib/seal/store-pg";
import type { Database, TransactionRow } from "./database.types";
import { closePool, sslFor } from "./pg";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const DATABASE_URL = process.env.DATABASE_URL ?? "";
const ready = Boolean(URL_ && ANON && SERVICE && DATABASE_URL);

type Client = SupabaseClient<Database>;
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

interface TestUser {
  id: string;
  client: Client;
  businessId: string;
}

// Direct Postgres access is used only where the REST API cannot show something (the text form
// of timestamptz, owner-level statements, catalog checks). The pooler is far away (Sydney), so
// each group of tests opens its own short connection instead of sharing one for the whole run.
const PG_CONNECT_ATTEMPTS = 3;

function pgConfig(): pg.ClientConfig {
  const ssl = sslFor(DATABASE_URL, process.env.DATABASE_SSL_CA);
  return {
    connectionString: DATABASE_URL,
    ssl,
    keepAlive: true,
    keepAliveInitialDelayMillis: 5_000,
    connectionTimeoutMillis: 15_000,
    // Client-side limit per query. Startup "options" (TimeZone, statement_timeout) are not
    // used: the Supabase pooler ignores them.
    query_timeout: 20_000,
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Opens a connection. Only the connect step is retried; queries and assertions never are. */
async function openDb(): Promise<pg.Client> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= PG_CONNECT_ATTEMPTS; attempt++) {
    const client = new pg.Client(pgConfig());
    // A connection dropped while idle emits "error"; without a listener it crashes the run.
    // A query in flight on a dropped connection still rejects, so the test still fails.
    client.on("error", () => {});
    try {
      await client.connect();
      return client;
    } catch (error) {
      lastError = error;
      await client.end().catch(() => {});
      if (attempt < PG_CONNECT_ATTEMPTS) await sleep(1_000 * attempt);
    }
  }
  throw lastError;
}

/** Runs fn on a short-lived connection and always closes it. */
async function withDb<T>(fn: (db: pg.Client) => Promise<T>): Promise<T> {
  const db = await openDb();
  try {
    return await fn(db);
  } finally {
    await db.end().catch(() => {});
  }
}

function toTransactionInput(row: Pick<TransactionRow, keyof TransactionInput>): TransactionInput {
  return {
    id: row.id,
    type: row.type,
    item: row.item,
    quantity: row.quantity,
    amount: Number(row.amount),
    channel: row.channel,
    category: row.category,
    corrects_id: row.corrects_id,
    note: row.note,
    source: row.source,
    created_at: row.created_at,
  };
}

describe.skipIf(!ready)("database integration (SPEC 4)", () => {
  let admin: Client;
  let a: TestUser;
  let b: TestUser;

  async function createUser(label: string): Promise<TestUser> {
    const email = `tera-test-${label}-${randomBytes(4).toString("hex")}@example.com`;
    const password = randomBytes(24).toString("base64url");
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw created.error;
    const client = createClient<Database>(URL_, ANON, noSession);
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;
    const id = created.data.user.id;
    const biz = await client.from("businesses").insert({ owner_id: id, name: `Usaha uji ${label}` }).select("id").single();
    if (biz.error) throw biz.error;
    return { id, client, businessId: biz.data.id };
  }

  function newTransaction(businessId: string, trxDate: string, patch: Partial<TransactionRow> = {}) {
    return {
      business_id: businessId,
      period: trxDate.slice(0, 7),
      trx_date: trxDate,
      type: "in" as const,
      channel: "cash" as const,
      item: "Es teh",
      quantity: 1,
      amount: 8000,
      ...patch,
    };
  }

  beforeAll(async () => {
    admin = createClient<Database>(URL_, SERVICE, noSession);
    a = await createUser("a");
    b = await createUser("b");
  });

  afterAll(async () => {
    for (const user of [a, b]) {
      if (user) await admin.auth.admin.deleteUser(user.id);
    }
  });

  describe("(a) V10: created_at round trip through Postgres timestamptz(3)", () => {
    it("gives the frozen V1 hash for every text form Postgres returns", async () => {
      // A row left by an interrupted earlier run would block the fixed V1 id.
      const stale = await admin.from("transactions").delete().eq("id", V1_TX.id);
      expect(stale.error).toBeNull();
      const insert = await admin.from("transactions").insert({
        ...newTransaction(a.businessId, "2026-11-03"),
        id: V1_TX.id,
        type: "in",
        channel: "qris",
        item: V1_TX.item,
        quantity: V1_TX.quantity,
        amount: V1_TX.amount,
        source: "manual",
        created_at: "2026-11-03T02:15:09.120Z",
      });
      expect(insert.error).toBeNull();

      const viaRest = await admin.from("transactions").select("*").eq("id", V1_TX.id).single();
      expect(viaRest.error).toBeNull();
      const row = viaRest.data as TransactionRow;

      // One round trip: the pooler ignores a TimeZone startup option, so the session time zone
      // is set in the same simple-query batch. The id is a fixed constant, checked before inlining.
      expect(V1_TX.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      const select = `select created_at::text as t from public.transactions where id = '${V1_TX.id}'`;
      const [utcText, jakartaText] = await withDb(async (db) => {
        const results = (await db.query(
          `set time zone 'UTC'; ${select}; set time zone 'Asia/Jakarta'; ${select};`,
        )) as unknown as pg.QueryResult<{ t: string }>[];
        return [results[1]!.rows[0]!.t, results[3]!.rows[0]!.t];
      });
      expect(utcText).toMatch(/\+00$/);
      expect(jakartaText).toMatch(/\+07$/);

      const texts = [row.created_at, utcText, jakartaText];
      expect(new Set(texts).size).toBeGreaterThan(1); // the database really returns different text
      for (const text of texts) {
        const hash = await sha256Hex(canonicalTransactionJson(toTransactionInput({ ...row, created_at: text })));
        expect(hash).toBe(expected.V10.hash);
      }
    });

    it("ignores created_at sent by a client and uses the server clock (rule 5)", async () => {
      const res = await a.client
        .from("transactions")
        .insert({ ...newTransaction(a.businessId, "2026-11-04"), created_at: "2000-01-01T00:00:00.000Z" })
        .select("created_at")
        .single();
      expect(res.error).toBeNull();
      expect(Date.now() - Date.parse(res.data!.created_at)).toBeLessThan(5 * 60_000);
    });
  });

  describe("(b) RLS: each business sees and changes only its own data (BR-01)", () => {
    let rowId: string;

    beforeAll(async () => {
      const res = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-11-05")).select("id").single();
      if (res.error) throw res.error;
      rowId = res.data.id;
    });

    it("B cannot read A's business, transactions, or audit log", async () => {
      expect((await b.client.from("businesses").select("id").eq("id", a.businessId)).data).toEqual([]);
      expect((await b.client.from("transactions").select("id").eq("business_id", a.businessId)).data).toEqual([]);
      expect((await b.client.from("audit_logs").select("id").eq("business_id", a.businessId)).data).toEqual([]);
    });

    it("B cannot update or delete A's transaction", async () => {
      const upd = await b.client.from("transactions").update({ amount: 1 }).eq("id", rowId).select("id");
      expect(upd.data ?? []).toEqual([]);
      const del = await b.client.from("transactions").delete().eq("id", rowId).select("id");
      expect(del.data ?? []).toEqual([]);
      const still = await admin.from("transactions").select("amount").eq("id", rowId).single();
      expect(Number(still.data?.amount)).toBe(8000);
    });

    it("B cannot insert into A's business or create a business for A", async () => {
      const ins = await b.client.from("transactions").insert(newTransaction(a.businessId, "2026-11-05"));
      expect(ins.error?.message).toMatch(/row-level security/i);
      const biz = await b.client.from("businesses").insert({ owner_id: a.id, name: "palsu" });
      expect(biz.error?.message).toMatch(/row-level security/i);
    });

    it("anonymous visitors read nothing", async () => {
      const anon = createClient<Database>(URL_, ANON, noSession);
      const res = await anon.from("transactions").select("id").limit(1);
      expect(res.data ?? []).toEqual([]);
    });
  });

  describe("(c) sample data only from the service role (BR-12)", () => {
    it("rejects source = 'sample' from a user", async () => {
      const res = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-11-06", { source: "sample" }));
      expect(res.error?.message).toMatch(/TERA_SAMPLE_FORBIDDEN/);
    });

    it("rejects changing source by a user", async () => {
      const row = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-11-06")).select("id").single();
      const res = await a.client.from("transactions").update({ source: "sample" }).eq("id", row.data!.id);
      expect(res.error?.message).toMatch(/TERA_SOURCE_LOCKED/);
    });

    it("accepts source = 'sample' from the service role", async () => {
      const res = await admin.from("transactions").insert(newTransaction(a.businessId, "2026-11-06", { source: "sample" }));
      expect(res.error).toBeNull();
    });
  });

  describe("(d) a sealed period is locked (BR-04)", () => {
    let rowId: string;

    beforeAll(async () => {
      const period = await admin.from("periods").insert({ business_id: a.businessId, period: "2026-10" });
      if (period.error) throw period.error;
      const row = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-10-10")).select("id").single();
      if (row.error) throw row.error;
      rowId = row.data.id;
      const seal = await admin
        .from("periods")
        .update({ status: "sealed", sealed_at: new Date().toISOString() })
        .eq("business_id", a.businessId)
        .eq("period", "2026-10");
      if (seal.error) throw seal.error;
    });

    it("rejects update, delete, and insert by the owner", async () => {
      expect((await a.client.from("transactions").update({ amount: 9 }).eq("id", rowId)).error?.message).toMatch(/TERA_PERIOD_SEALED/);
      expect((await a.client.from("transactions").delete().eq("id", rowId)).error?.message).toMatch(/TERA_PERIOD_SEALED/);
      expect((await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-10-11"))).error?.message).toMatch(
        /TERA_PERIOD_SEALED/,
      );
    });

    it("rejects changes by the service role too", async () => {
      expect((await admin.from("transactions").update({ amount: 9 }).eq("id", rowId)).error?.message).toMatch(/TERA_PERIOD_SEALED/);
    });

    it("does not let a sealed period reopen", async () => {
      const res = await admin
        .from("periods")
        .update({ status: "open", sealed_at: null })
        .eq("business_id", a.businessId)
        .eq("period", "2026-10");
      expect(res.error?.message).toMatch(/TERA_PERIOD_SEALED/);
    });

    it("blocks writes while a report is pending (SPEC 4.1)", async () => {
      const report = await admin.from("reports").insert({
        doc_id: `TERA-${randomBytes(4).toString("hex").toUpperCase()}`,
        business_id: a.businessId,
        period: "2026-09",
        data_hash: "a".repeat(64),
        file_hash: "b".repeat(64),
        file_path: "test/2026-09.pdf",
        tx_hash: `0x${"c".repeat(64)}`,
      });
      expect(report.error).toBeNull();
      const res = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-09-10"));
      expect(res.error?.message).toMatch(/TERA_PERIOD_PENDING/);
    });

    it("tells the owner, but not another user, whether a period is locked (migration 0006)", async () => {
      const args = { p_business_id: a.businessId, p_period: "2026-10" };
      const owner = await a.client.rpc("tera_assert_period_writable", args);
      expect(owner.error?.message).toMatch(/TERA_PERIOD_SEALED/);
      const other = await b.client.rpc("tera_assert_period_writable", args);
      expect(other.error).toBeNull();
      const pendingOther = await b.client.rpc("tera_assert_period_writable", { p_business_id: a.businessId, p_period: "2026-09" });
      expect(pendingOther.error).toBeNull();
      // The silent answer does not open a write path: RLS still rejects B's insert.
      const ins = await b.client.from("transactions").insert(newTransaction(a.businessId, "2026-10-12"));
      expect(ins.error?.message).toMatch(/row-level security/i);
      // Server code (service role) keeps the full check.
      const server = await admin.rpc("tera_assert_period_writable", args);
      expect(server.error?.message).toMatch(/TERA_PERIOD_SEALED/);
    });
  });

  describe("(e) audit_logs is append-only (rule 9)", () => {
    it("records transaction changes automatically", async () => {
      const res = await a.client.from("audit_logs").select("action, actor_id").eq("business_id", a.businessId);
      expect(res.error).toBeNull();
      const actions = (res.data ?? []).map((r) => r.action);
      expect(actions).toContain("trx_create");
      expect((res.data ?? []).some((r) => r.actor_id === a.id)).toBe(true);
    });

    it("rejects update and delete by the owner", async () => {
      const upd = await a.client.from("audit_logs").update({ action: "trx_update" }).eq("business_id", a.businessId);
      expect(upd.error?.message).toMatch(/permission denied/i);
      const del = await a.client.from("audit_logs").delete().eq("business_id", a.businessId);
      expect(del.error?.message).toMatch(/permission denied/i);
    });

    it("rejects update and delete by the service role", async () => {
      const upd = await admin.from("audit_logs").update({ action: "trx_update" }).eq("business_id", a.businessId);
      expect(upd.error?.message).toMatch(/permission denied/i);
      const del = await admin.from("audit_logs").delete().eq("business_id", a.businessId);
      expect(del.error?.message).toMatch(/permission denied/i);
    });

    it("rejects update, delete, and truncate by the database owner", async () => {
      await withDb(async (db) => {
        await expect(
          db.query("update public.audit_logs set action = 'trx_update' where business_id = $1", [a.businessId]),
        ).rejects.toThrow(/TERA_AUDIT_APPEND_ONLY/);
        await expect(db.query("delete from public.audit_logs where business_id = $1", [a.businessId])).rejects.toThrow(
          /TERA_AUDIT_APPEND_ONLY/,
        );
        await expect(db.query("truncate public.audit_logs")).rejects.toThrow(/TERA_AUDIT_APPEND_ONLY/);
      });
    });
  });

  describe("(f) Storage bucket reports is private (SPEC 4, rule 3)", () => {
    const pdf = new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], { type: "application/pdf" }); // "%PDF-"

    it("exists and is not public", async () => {
      const res = await admin.storage.getBucket("reports");
      expect(res.error).toBeNull();
      expect(res.data?.public).toBe(false);
    });

    it("lets only the service role write and read", async () => {
      const path = `tera-test/${a.businessId}/${randomBytes(4).toString("hex")}.pdf`;
      try {
        const up = await admin.storage.from("reports").upload(path, pdf, { contentType: "application/pdf" });
        expect(up.error).toBeNull();
        const down = await admin.storage.from("reports").download(path);
        expect(down.error).toBeNull();

        const ownerRead = await a.client.storage.from("reports").download(path);
        expect(ownerRead.data).toBeNull();
        const ownerList = await a.client.storage.from("reports").list(`tera-test/${a.businessId}`);
        expect(ownerList.data ?? []).toHaveLength(0);
        const ownerUpload = await a.client.storage.from("reports").upload(`${path}.x.pdf`, pdf, { contentType: "application/pdf" });
        expect(ownerUpload.error).not.toBeNull();

        const anon = createClient<Database>(URL_, ANON, noSession);
        const anonRead = await anon.storage.from("reports").download(path);
        expect(anonRead.data).toBeNull();
        const publicUrl = anon.storage.from("reports").getPublicUrl(path).data.publicUrl;
        expect((await fetch(publicUrl)).ok).toBe(false);
      } finally {
        await admin.storage.from("reports").remove([path]);
      }
    });
  });

  describe("(g) SECURITY DEFINER functions are locked down", () => {
    it("set search_path and grant EXECUTE only where clients need it", async () => {
      const rows = await withDb(async (db) => {
        const res = await db.query<{ name: string; search_path_ok: boolean; anon: boolean; authenticated: boolean; public_grant: boolean }>(`
          select p.proname as name,
                 coalesce('search_path=""' = any(p.proconfig), false) as search_path_ok,
                 has_function_privilege('anon', p.oid, 'execute') as anon,
                 has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
                 coalesce(exists (select 1 from aclexplode(p.proacl) x where x.grantee = 0 and x.privilege_type = 'EXECUTE'), p.proacl is null) as public_grant
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.prosecdef and p.proname like 'tera\_%'
          order by p.proname`);
        return res.rows;
      });
      const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
      expect(Object.keys(byName).sort()).toEqual([
        "tera_assert_period_writable",
        "tera_audit_share_tokens",
        "tera_audit_transactions",
        "tera_owns_business",
      ]);
      for (const row of rows) {
        expect(row.search_path_ok, row.name).toBe(true);
        expect(row.public_grant, row.name).toBe(false);
        expect(row.anon, row.name).toBe(false);
      }
      // Called by RLS policies and by the invoker trigger as the client.
      expect(byName.tera_owns_business?.authenticated).toBe(true);
      expect(byName.tera_assert_period_writable?.authenticated).toBe(true);
      // Trigger-only functions: nobody calls them directly.
      expect(byName.tera_audit_transactions?.authenticated).toBe(false);
      expect(byName.tera_audit_share_tokens?.authenticated).toBe(false);
    });

    it("audit triggers still write after EXECUTE was revoked", async () => {
      const row = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-11-07")).select("id").single();
      expect(row.error).toBeNull();
      const audit = await a.client.from("audit_logs").select("action").eq("entity_id", row.data!.id);
      expect(audit.data?.map((r) => r.action)).toEqual(["trx_create"]);
    });
  });

  describe("(h) amount limits and period format (SPEC 3.0, 4)", () => {
    const MAX = 1_000_000_000_000;

    it("rejects a negative amount and an amount above 1 trillion", async () => {
      const results = await Promise.all(
        [-1, -MAX, MAX + 1].map((amount) => a.client.from("transactions").insert(newTransaction(a.businessId, "2026-11-08", { amount }))),
      );
      for (const res of results) expect(res.error?.message).toMatch(/violates check constraint "transactions_amount_check"/);
    });

    it("accepts the bounds 0 and 1 trillion, as SPEC 3.0 allows (0 <= amount <= 1000000000000)", async () => {
      const results = await Promise.all(
        [0, MAX].map((amount) => a.client.from("transactions").insert(newTransaction(a.businessId, "2026-11-08", { amount }))),
      );
      for (const res of results) expect(res.error).toBeNull();
    });

    // Non-ASCII digits: fullwidth (U+FF10..) and Arabic-Indic (U+0660..). The database uses ICU,
    // where \d would match them, so the checks use [0-9] (migration 0006).
    const nonAsciiMonthly = ["２０２６-01", "٢٠٢٦-01", "2026-０１", "2026-٠١"];
    const nonAsciiAnnual = ["２０２６", "٢٠٢٦", "202６"];
    const badMonthly = ["2026", "2026-1", "2026-00", "2026-13", "26-01", "2026/01", "2026-01 ", " 2026-01", "2026-01-01", "", ...nonAsciiMonthly];

    it("periods accept only YYYY-MM", async () => {
      const ok = await a.client.from("periods").insert({ business_id: a.businessId, period: "2026-01" });
      expect(ok.error).toBeNull();
      const results = await Promise.all(badMonthly.map((period) => a.client.from("periods").insert({ business_id: a.businessId, period })));
      results.forEach((res, i) => expect(res.error?.message, JSON.stringify(badMonthly[i])).toMatch(/violates check constraint "periods_period_check"/));
    });

    it("transactions accept only ASCII YYYY-MM", async () => {
      const ok = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-01-05", { period: "2026-01" }));
      expect(ok.error).toBeNull();
      const bad = ["2026-1", ...nonAsciiMonthly];
      const results = await Promise.all(
        bad.map((period) => a.client.from("transactions").insert(newTransaction(a.businessId, "2026-01-05", { period }))),
      );
      results.forEach((res, i) => expect(res.error?.message, JSON.stringify(bad[i])).toMatch(/violates check constraint "transactions_period_check"/));
    });

    it("reports accept YYYY-MM for monthly and YYYY for annual only", async () => {
      const report = (kind: "monthly" | "annual", period: string) =>
        admin.from("reports").insert({
          doc_id: `TERA-${randomBytes(4).toString("hex").toUpperCase()}`,
          business_id: b.businessId,
          kind,
          period,
          data_hash: "a".repeat(64),
          file_hash: "b".repeat(64),
          file_path: `test/${period}.pdf`,
          tx_hash: `0x${"c".repeat(64)}`,
        });

      expect((await report("monthly", "2026-01")).error).toBeNull();
      expect((await report("annual", "2026")).error).toBeNull();

      const bad: Array<["monthly" | "annual", string]> = [
        ...badMonthly.map((p): ["monthly", string] => ["monthly", p]),
        ...["2026-01", "26", "20260", "2026 ", "", ...nonAsciiAnnual].map((p): ["annual", string] => ["annual", p]),
      ];
      const results = await Promise.all(bad.map(([kind, period]) => report(kind, period)));
      results.forEach((res, i) => expect(res.error?.message, JSON.stringify(bad[i])).toMatch(/violates check constraint "reports_kind_period_check"/));
    });
  });

  describe("(i) expense category (migration 0009, SPEC 3.0 version 4.0)", () => {
    const TYPE_RULE = /violates check constraint "transactions_category_type_check"/;

    it("type out needs a category; in and prive must not have one", async () => {
      const noCategory = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-11-09", { type: "out" }));
      expect(noCategory.error?.message).toMatch(TYPE_RULE);
      const inWith = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-11-09", { category: "hpp" }));
      expect(inWith.error?.message).toMatch(TYPE_RULE);
      const priveWith = await a.client
        .from("transactions")
        .insert(newTransaction(a.businessId, "2026-11-09", { type: "prive", category: "biaya_lain" }));
      expect(priveWith.error?.message).toMatch(TYPE_RULE);
      // Service role (seed) is held to the same rule.
      expect((await admin.from("transactions").insert(newTransaction(a.businessId, "2026-11-09", { type: "out" }))).error?.message).toMatch(TYPE_RULE);
    });

    it("rejects an unknown category value", async () => {
      const res = await a.client
        .from("transactions")
        .insert(newTransaction(a.businessId, "2026-11-09", { type: "out", category: "bahan" as unknown as "hpp" }));
      expect(res.error?.message).toMatch(/violates check constraint "transactions_category_check"/);
    });

    it("accepts each category for out and stores it; audit_logs records it before and after", async () => {
      for (const category of ["hpp", "biaya_tetap", "biaya_lain"] as const) {
        const res = await a.client
          .from("transactions")
          .insert(newTransaction(a.businessId, "2026-11-10", { type: "out", category }))
          .select("id, category")
          .single();
        expect(res.error).toBeNull();
        expect(res.data?.category).toBe(category);
      }
      const row = await a.client
        .from("transactions")
        .insert(newTransaction(a.businessId, "2026-11-10", { type: "out", category: "hpp" }))
        .select("id")
        .single();
      expect(row.error).toBeNull();
      const upd = await a.client.from("transactions").update({ category: "biaya_tetap" }).eq("id", row.data!.id);
      expect(upd.error).toBeNull();
      // Switching to income needs category null in the same update.
      expect((await a.client.from("transactions").update({ type: "in" }).eq("id", row.data!.id)).error?.message).toMatch(TYPE_RULE);
      expect((await a.client.from("transactions").update({ type: "in", category: null }).eq("id", row.data!.id)).error).toBeNull();

      const audit = await a.client
        .from("audit_logs")
        .select("action, before, after")
        .eq("entity_id", row.data!.id)
        .order("id", { ascending: true });
      expect(audit.error).toBeNull();
      const entries = (audit.data ?? []) as { action: string; before: { category?: unknown } | null; after: { category?: unknown } | null }[];
      expect(entries.map((e) => e.action)).toEqual(["trx_create", "trx_update", "trx_update"]);
      expect(entries[0]?.after?.category).toBe("hpp");
      expect(entries[1]?.before?.category).toBe("hpp");
      expect(entries[1]?.after?.category).toBe("biaya_tetap");
      expect(entries[2]?.after?.category).toBeNull();
    });

    it("the type rule is NOT VALID (old rows untouched); the value check is validated", async () => {
      const rows = await withDb(async (db) =>
        (
          await db.query<{ conname: string; convalidated: boolean }>(
            `select conname, convalidated from pg_constraint
              where conrelid = 'public.transactions'::regclass
                and conname in ('transactions_category_check', 'transactions_category_type_check')
              order by conname`,
          )
        ).rows,
      );
      expect(rows).toEqual([
        { conname: "transactions_category_check", convalidated: true },
        { conname: "transactions_category_type_check", convalidated: false },
      ]);
    });

    it("the period lock still answers first: a sealed period says TERA_PERIOD_SEALED, not a category error", async () => {
      const res = await a.client.from("transactions").insert(newTransaction(a.businessId, "2026-10-12", { type: "out" }));
      expect(res.error?.message).toMatch(/TERA_PERIOD_SEALED/);
      const ok = await a.client
        .from("transactions")
        .insert(newTransaction(a.businessId, "2026-10-12", { type: "out", category: "hpp" }));
      expect(ok.error?.message).toMatch(/TERA_PERIOD_SEALED/);
    });
  });

  describe("(j) business profile (migration 0010, TASKS langkah B3)", () => {
    const valid = (): ProfileData => {
      const r = validateProfile(
        {
          ...EMPTY_PROFILE,
          name: "Usaha uji a",
          businessType: "kriya",
          description: "Anyaman bambu.\nPesanan khusus.",
          foundedYear: "2019",
          employeeCount: "3",
          nib: "0000000000123",
          address: "Jl. Uji No. 1",
          city: "Bantul",
          province: "DI Yogyakarta",
          latitude: "-7.888123",
          longitude: "110.333456",
          phone: "+620000000000",
          publicEmail: "uji@example.com",
          instagram: "usaha.uji",
          website: "https://example.com/uji",
          publicProfile: true,
        },
        new Date().getFullYear(),
      );
      if (!r.ok) throw new Error(JSON.stringify(r.errors));
      return r.data;
    };

    it("a new business starts private with an empty profile", async () => {
      const res = await loadProfile(b.client, b.businessId);
      expect(res).toMatchObject({ ok: true, data: { public_profile: false, nib: null, latitude: null, city: null } });
    });

    it("the owner saves and reads back the profile (same code as the page)", async () => {
      const saved = await saveProfile(a.client, a.businessId, valid());
      expect(saved).toEqual({ ok: true, data: null });
      const back = await loadProfile(a.client, a.businessId);
      expect(back).toEqual({ ok: true, data: valid() });
    });

    it("the seal flow reads the profile for the PDF without NIB or coordinates", async () => {
      try {
        const business = await new PgSealStore().findBusinessByOwner(a.id);
        expect(business?.profile).toEqual({
          businessType: "kriya",
          address: "Jl. Uji No. 1",
          city: "Bantul",
          province: "DI Yogyakarta",
          phone: "+620000000000",
          publicEmail: "uji@example.com",
          instagram: "usaha.uji",
          website: "https://example.com/uji",
        });
        const text = JSON.stringify(business);
        for (const s of ["0000000000123", "-7.888", "110.333", "Anyaman"]) expect(text).not.toContain(s);
        // A business with an empty profile has none (no profile block in the PDF).
        expect((await new PgSealStore().findBusinessByOwner(b.id))?.profile).toBeUndefined();
      } finally {
        await closePool();
      }
    });

    it("another user can neither read nor change it (RLS)", async () => {
      expect((await loadProfile(b.client, a.businessId)).ok).toBe(false);
      const res = await saveProfile(b.client, a.businessId, { ...valid(), name: "Diambil alih", public_profile: false });
      expect(res.ok).toBe(false);
      const raw = await b.client.from("businesses").update({ city: "Palsu" }).eq("id", a.businessId).select("id");
      expect(raw.data ?? []).toEqual([]);
      const still = await admin.from("businesses").select("name, city, public_profile").eq("id", a.businessId).single();
      expect(still.data).toEqual({ name: "Usaha uji a", city: "Bantul", public_profile: true });
    });

    it("the owner cannot hand the business to another user (WITH CHECK owner_id)", async () => {
      const res = await a.client.from("businesses").update({ owner_id: b.id }).eq("id", a.businessId).select("id");
      expect(res.error?.message ?? "").toMatch(/row-level security/i);
    });

    it("anonymous visitors read no profile", async () => {
      const anon = createClient<Database>(URL_, ANON, noSession);
      const res = await anon.from("businesses").select("name, nib, latitude").eq("id", a.businessId);
      expect(res.data ?? []).toEqual([]);
    });

    it("businesses keeps owner-only policies for select, insert, and update, and none for delete", async () => {
      const rows = await withDb(async (db) =>
        (
          await db.query<{ policyname: string; cmd: string; qual: string | null; with_check: string | null }>(
            `select policyname, cmd, qual, with_check from pg_policies
              where schemaname = 'public' and tablename = 'businesses' order by policyname`,
          )
        ).rows,
      );
      expect(rows.map((r) => [r.policyname, r.cmd])).toEqual([
        ["businesses_insert", "INSERT"],
        ["businesses_select", "SELECT"],
        ["businesses_update", "UPDATE"],
      ]);
      const update = rows.find((r) => r.cmd === "UPDATE");
      expect(update?.qual).toMatch(/owner_id = \(?\s*select auth\.uid\(\)/i);
      expect(update?.with_check).toMatch(/owner_id = \(?\s*select auth\.uid\(\)/i);
    });

    it("the database rejects every invalid value, also from the service role", async () => {
      const nextYear = new Date().getFullYear() + 2;
      const bad: Partial<Record<keyof ProfileData, unknown>>[] = [
        { business_type: "makanan" },
        { description: "a".repeat(501) },
        { description: "" },
        { founded_year: 1899 },
        { founded_year: nextYear },
        { address: "a".repeat(301) },
        { city: "a".repeat(101) },
        { province: "a".repeat(101) },
        { latitude: 91, longitude: 0 },
        { latitude: 0, longitude: 181 },
        { latitude: -7.8, longitude: null },
        { latitude: null, longitude: 110.3 },
        { phone: "0812abc456" },
        { phone: "1234567" },
        { phone: "081234+5678" },
        { phone: "０８１２３４５６７８" }, // full-width digits
        { public_email: "bukan-email" },
        { instagram: "nama akun" },
        { website: "http://example.com" },
        { website: "javascript:alert(1)" },
        { website: "https://example.com/a b" },
        { employee_count: -1 },
        { nib: "123456789012" },
        { nib: "١٢٣٤٥٦٧٨٩٠١٢٣" }, // Arabic-Indic digits
      ];
      for (const patch of bad) {
        const owner = await a.client.from("businesses").update(patch as never).eq("id", a.businessId).select("id");
        expect(owner.error?.code, JSON.stringify(patch)).toBe("23514");
        const service = await admin.from("businesses").update(patch as never).eq("id", a.businessId).select("id");
        expect(service.error?.code, JSON.stringify(patch)).toBe("23514");
      }
      const ok = await a.client
        .from("businesses")
        .update({ founded_year: new Date().getFullYear(), latitude: -90, longitude: 180, employee_count: 0, website: "https://example.com:8443/a?b=c#d" })
        .eq("id", a.businessId)
        .select("id");
      expect(ok.error).toBeNull();
      expect(ok.data).toHaveLength(1);
    });
  });
});
