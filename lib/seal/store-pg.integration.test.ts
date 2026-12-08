/**
 * Seal flow on the project database (npm run test:db) with a local anvil chain.
 * Covers the Postgres store (SPEC 5 steps 3, 7, 9, 10), the period lock trigger for pending
 * and sealed periods (SPEC 4.1), audit_logs period_seal / year_seal, advisory locks, and
 * Storage upload. Each run creates a throwaway user and deletes it (cascade) at the end.
 * No Sepolia.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadChainEnv } from "@/lib/chain/config";
import { ChainGateway } from "@/lib/chain/gateway";
import { deployRegistry, findAnvil, fund, hasArtifact, startAnvil, type Anvil } from "@/lib/chain/testing/anvil";
import { sha256Bytes } from "@/lib/hash";
import type { Database } from "@/lib/supabase/database.types";
import { closePool, getPool, withAdvisoryLock } from "@/lib/supabase/pg";
import { monthlyDataHash } from "@/lib/hash";
import { SealError } from "./errors";
import { REPORTS_BUCKET, SupabaseReportFiles } from "./files-supabase";
import { SealService } from "./service";
import { PgSealStore } from "./store-pg";
import type { Business } from "./types";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const anvilBin = findAnvil();
const ready = Boolean(URL_ && SERVICE && process.env.DATABASE_URL && anvilBin && hasArtifact());

const KEY = generatePrivateKey();
const account = privateKeyToAccount(KEY);
const NOW = new Date("2026-12-07T05:00:00.000Z");

describe.skipIf(!ready)("segel dengan database proyek dan anvil", { timeout: 120_000 }, () => {
  let admin: SupabaseClient<Database>;
  let anvil: Anvil;
  let chain: ChainGateway;
  let store: PgSealStore;
  let userId = "";
  let business: Business;
  const uploaded: string[] = [];

  let onUpload: (() => Promise<void>) | null = null;

  function service(receiptTimeoutMs = 10_000) {
    const files = new SupabaseReportFiles(admin);
    return new SealService({
      store,
      files: {
        upload: async (path, bytes) => {
          if (onUpload) await onUpload();
          uploaded.push(path);
          await files.upload(path, bytes);
        },
        remove: (path) => files.remove(path),
      },
      chain,
      settings: {
        mode: "contract",
        allowCurrentPeriod: false,
        pendingTimeoutMinutes: 30,
        receiptTimeoutMs,
        appBaseUrl: "http://localhost:3000",
      },
      now: () => NOW,
      logger: { error: () => {}, warn: () => {} },
    });
  }

  async function addTransactions(period: string, days: string[]) {
    const rows = days.map((d, i) => ({
      business_id: business.id,
      period,
      trx_date: `${period}-${d}`,
      type: (i % 3 === 0 ? "in" : i % 3 === 1 ? "out" : "prive") as "in" | "out" | "prive",
      channel: "cash" as const,
      category: i % 3 === 1 ? ("hpp" as const) : null,
      item: `Barang ${i}`,
      quantity: 1,
      amount: 10_000 + i,
    }));
    const res = await admin.from("transactions").insert(rows);
    if (res.error) throw new Error(res.error.message);
  }

  beforeAll(async () => {
    admin = createClient<Database>(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
    const email = `tera-seal-${randomBytes(4).toString("hex")}@example.com`;
    const created = await admin.auth.admin.createUser({ email, password: randomBytes(24).toString("base64url"), email_confirm: true });
    if (created.error) throw new Error(created.error.message);
    userId = created.data.user.id;
    const biz = await admin.from("businesses").insert({ owner_id: userId, name: "Usaha Uji Segel" }).select("id, name").single();
    if (biz.error) throw new Error(biz.error.message);
    business = { id: biz.data.id, ownerId: userId, name: biz.data.name };

    anvil = await startAnvil(anvilBin as string);
    await fund(anvil, account.address);
    const registry = await deployRegistry(anvil, account, account.address);
    chain = new ChainGateway(
      loadChainEnv(
        {
          SEPOLIA_RPC_URL: anvil.url,
          PLATFORM_PRIVATE_KEY: KEY,
          PLATFORM_ADDRESS: account.address,
          TERA_CONTRACT_ADDRESS: registry,
        },
        { allowLocalChain: true },
      ),
      { sendLock: (fn) => withAdvisoryLock("tera:seal:send:test", fn), pollingIntervalMs: 100 },
    );
    store = new PgSealStore();
  });

  afterAll(async () => {
    if (uploaded.length > 0) await admin.storage.from(REPORTS_BUCKET).remove(uploaded);
    if (userId) await admin.auth.admin.deleteUser(userId);
    await anvil?.stop();
    await closePool();
  });

  it("menemukan usaha milik pengguna saja", async () => {
    expect(await store.findBusinessByOwner(userId)).toEqual({ ...business, openingCash: 0 });
    expect(await store.findBusinessByOwner("00000000-0000-4000-8000-000000000000")).toBeNull();
  });

  it("segel sukses: reports, periods, daily_hashes, audit_logs, Storage, dan periode terkunci", async () => {
    await addTransactions("2026-10", ["02", "02", "15", "31"]);
    const out = await service().sealMonthly(business, userId, "2026-10");
    expect(out.status).toBe("sealed");

    const report = await admin.from("reports").select("*").eq("doc_id", out.report.docId).single();
    expect(report.data).toMatchObject({ status: "sealed", kind: "monthly", period: "2026-10", tx_hash: out.report.txHash });
    const period = await admin.from("periods").select("status").eq("business_id", business.id).eq("period", "2026-10").single();
    expect(period.data?.status).toBe("sealed");
    const daily = await admin.from("daily_hashes").select("trx_date", { count: "exact" }).eq("business_id", business.id).eq("period", "2026-10");
    expect(daily.count).toBe(31);
    const audit = await admin.from("audit_logs").select("action, actor_id, entity_id, after").eq("business_id", business.id).eq("action", "period_seal");
    expect(audit.data).toHaveLength(1);
    expect(audit.data?.[0]).toMatchObject({ actor_id: userId, entity_id: report.data?.id });

    const file = await admin.storage.from(REPORTS_BUCKET).download(`${business.id}/${out.report.docId}.pdf`);
    expect(file.error).toBeNull();
    expect(await sha256Bytes(new Uint8Array(await (file.data as Blob).arrayBuffer()))).toBe(out.report.fileHash);

    const blocked = await admin.from("transactions").insert({
      business_id: business.id,
      period: "2026-10",
      trx_date: "2026-10-20",
      type: "in",
      channel: "cash",
      item: "Telat",
      amount: 1,
    });
    expect(blocked.error?.message).toContain("TERA_PERIOD_SEALED");

    await expect(service().sealMonthly(business, userId, "2026-10")).rejects.toMatchObject({ code: "ALREADY_SEALED" });
  });

  it("laporan pending mengunci transaksi; rekonsiliasi lalu menuntaskannya", async () => {
    await addTransactions("2026-09", ["01", "10"]);
    await anvil.rpc("evm_setAutomine", [false]);
    try {
      const first = await service(500).sealMonthly(business, userId, "2026-09");
      expect(first.status).toBe("pending");
      const blocked = await admin.from("transactions").insert({
        business_id: business.id,
        period: "2026-09",
        trx_date: "2026-09-11",
        type: "in",
        channel: "cash",
        item: "Saat pending",
        amount: 1,
      });
      expect(blocked.error?.message).toContain("TERA_PERIOD_PENDING");
      await anvil.rpc("evm_mine");
    } finally {
      await anvil.rpc("evm_setAutomine", [true]);
    }
    const done = await service().sealMonthly(business, userId, "2026-09");
    expect(done.status).toBe("sealed");
  });

  it("dua permintaan segel bersamaan untuk periode sama: satu menyegel, satu ditolak", async () => {
    await addTransactions("2026-08", ["05"]);
    const results = await Promise.allSettled([
      service().sealMonthly(business, userId, "2026-08"),
      service().sealMonthly(business, userId, "2026-08"),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(failed[0]?.reason).toBeInstanceOf(SealError);
    expect((failed[0]?.reason as SealError).code).toBe("ALREADY_SEALED");
    const count = await admin.from("reports").select("id", { count: "exact" }).eq("business_id", business.id).eq("period", "2026-08");
    expect(count.count).toBe(1);
  });

  it("estimasi revert: baris pending dan file dibersihkan, periode tetap terbuka", async () => {
    await addTransactions("2026-07", ["09"]);
    const stranger = privateKeyToAccount(generatePrivateKey());
    const foreign = await deployRegistry(anvil, account, stranger.address);
    const foreignChain = new ChainGateway(
      loadChainEnv(
        { SEPOLIA_RPC_URL: anvil.url, PLATFORM_PRIVATE_KEY: KEY, PLATFORM_ADDRESS: account.address, TERA_CONTRACT_ADDRESS: foreign },
        { allowLocalChain: true },
      ),
      { pollingIntervalMs: 100 },
    );
    const svc = new SealService({
      store,
      files: new SupabaseReportFiles(admin),
      chain: foreignChain,
      settings: { mode: "contract", allowCurrentPeriod: false, pendingTimeoutMinutes: 30, receiptTimeoutMs: 5_000, appBaseUrl: "http://localhost:3000" },
      now: () => NOW,
      logger: { error: () => {}, warn: () => {} },
    });
    await expect(svc.sealMonthly(business, userId, "2026-07")).rejects.toMatchObject({ code: "SEAL_FAILED" });
    const reports = await admin.from("reports").select("id").eq("business_id", business.id).eq("period", "2026-07");
    expect(reports.data).toHaveLength(0);
    const files = await admin.storage.from(REPORTS_BUCKET).list(business.id);
    const docs = (files.data ?? []).map((f) => f.name);
    const sealedDocs = await admin.from("reports").select("doc_id").eq("business_id", business.id);
    expect(docs.sort()).toEqual((sealedDocs.data ?? []).map((r) => `${r.doc_id}.pdf`).sort());
    const period = await admin.from("periods").select("status").eq("business_id", business.id).eq("period", "2026-07").maybeSingle();
    expect(period.data?.status ?? "open").toBe("open");
  });

  it("segel tahunan: ANNUAL_NOT_READY lalu sukses dengan year_seal", async () => {
    await addTransactions("2025-02", ["03"]);
    await addTransactions("2025-06", ["04"]);
    await service().sealMonthly(business, userId, "2025-02");
    await expect(service().sealAnnual(business, userId, "2025")).rejects.toMatchObject({
      code: "ANNUAL_NOT_READY",
      message: "Bulan Juni 2025 belum disegel. Segel dulu laporan bulanannya.",
    });
    await service().sealMonthly(business, userId, "2025-06");
    const out = await service().sealAnnual(business, userId, "2025");
    expect(out.status).toBe("sealed");
    const report = await admin.from("reports").select("kind, period, status").eq("doc_id", out.report.docId).single();
    expect(report.data).toEqual({ kind: "annual", period: "2025", status: "sealed" });
    const audit = await admin.from("audit_logs").select("action").eq("business_id", business.id).eq("action", "year_seal");
    expect(audit.data).toHaveLength(1);
  });
  it("penulis yang sedang berjalan ditunggu; baris pending baru dibuat setelah ia commit", async () => {
    await addTransactions("2026-06", ["01"]);
    const writer = await getPool().connect();
    try {
      await writer.query("begin");
      await writer.query(
        `insert into public.transactions (business_id, period, trx_date, type, channel, item, amount)
         values ($1, '2026-06', '2026-06-02', 'in', 'cash', 'Penulis lambat', 7777)`,
        [business.id],
      );
      const sealing = service().sealMonthly(business, userId, "2026-06");
      await new Promise((r) => setTimeout(r, 2_000));
      const during = await admin.from("reports").select("id").eq("business_id", business.id).eq("period", "2026-06");
      expect(during.data).toHaveLength(0); // the pending insert waits for the writer
      await writer.query("commit");
      const out = await sealing;
      expect(out.status).toBe("sealed");

      const rows = await store.listConfirmedTransactions(business.id, "2026-06");
      expect(rows.some((r) => r.item === "Penulis lambat")).toBe(true);
      const again = await monthlyDataHash({ businessId: business.id, period: "2026-06", transactions: rows, coveredUntil: null });
      expect(again.dataHash).toBe(out.report.dataHash);
    } finally {
      await writer.query("rollback").catch(() => {});
      writer.release();
    }
  });

  it("tulis transaksi setelah baris pending dibuat ditolak TERA_PERIOD_PENDING", async () => {
    await addTransactions("2026-05", ["03"]);
    let attempt: string | null = null;
    onUpload = async () => {
      const res = await admin.from("transactions").insert({
        business_id: business.id,
        period: "2026-05",
        trx_date: "2026-05-04",
        type: "in",
        channel: "cash",
        item: "Saat segel",
        amount: 1,
      });
      attempt = res.error?.message ?? "diterima";
    };
    try {
      const out = await service().sealMonthly(business, userId, "2026-05");
      expect(out.status).toBe("sealed");
    } finally {
      onUpload = null;
    }
    expect(attempt).toContain("TERA_PERIOD_PENDING");
  });

  it("constraint 0007: sealed wajib lengkap, tx_hash wajib disertai hash", async () => {
    const base = { business_id: business.id, kind: "monthly" as const, submitted_at: new Date().toISOString() };
    const sealedNoTx = await admin.from("reports").insert({
      ...base,
      doc_id: "TERA-CHKSEAL1",
      period: "2024-11",
      status: "sealed",
      sealed_at: new Date().toISOString(),
      data_hash: "a".repeat(64),
      file_hash: "b".repeat(64),
      file_path: "x.pdf",
    });
    expect(sealedNoTx.error?.message).toContain("reports_sealed_complete_check");
    const txNoHash = await admin.from("reports").insert({
      ...base,
      doc_id: "TERA-CHKSEAL2",
      period: "2024-12",
      tx_hash: `0x${"c".repeat(64)}`,
    });
    expect(txNoHash.error?.message).toContain("reports_tx_needs_hashes_check");
    const halfHashes = await admin.from("reports").insert({
      ...base,
      doc_id: "TERA-CHKSEAL3",
      period: "2024-10",
      data_hash: "a".repeat(64),
    });
    expect(halfHashes.error?.message).toContain("reports_hashes_together_check");
  });
});
