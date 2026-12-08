/**
 * Public verification and the owner data check against a local anvil node with TeraRegistry
 * (contracts/out). Covers every status: match, mismatch, pending, not-found, unavailable.
 */
import { randomUUID } from "node:crypto";
import { custom, getAddress, http, type Address } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadChainEnv } from "@/lib/chain/config";
import { ChainGateway, createMemoryLock } from "@/lib/chain/gateway";
import { deployRegistry, findAnvil, fund, hasArtifact, startAnvil, type Anvil } from "@/lib/chain/testing/anvil";
import { SealService } from "@/lib/seal/service";
import { MemoryReportFiles, MemorySealStore, type MemoryTransaction } from "@/lib/seal/store-memory";
import { HASH_RULES_V4_SINCE, checkMonthlyData } from "./owner-check";
import { createReadOnlyGateway, loadReadOnlyChain } from "./read-chain";
import { NOT_FOUND, PUBLIC_KEYS, PublicVerifier, type VerifyRow, type VerifyStore } from "./service";

const anvilBin = findAnvil();
const ready = Boolean(anvilBin) && hasArtifact();

const KEY = generatePrivateKey();
const account = privateKeyToAccount(KEY);
const H = (c: string) => c.repeat(64);

class MemoryVerifyStore implements VerifyStore {
  rows = new Map<string, VerifyRow & { businessId: string }>();
  async findByDocId(docId: string): Promise<VerifyRow | null> {
    const r = this.rows.get(docId);
    if (!r) return null;
    // Same column list as SupabaseVerifyStore: business_id is never returned.
    const { businessId: _omit, ...row } = r;
    void _omit;
    return row;
  }
}

function sealedRow(docId: string, over: Partial<VerifyRow> = {}): VerifyRow & { businessId: string } {
  return {
    businessId: randomUUID(),
    docId,
    kind: "monthly",
    period: "2026-01",
    status: "sealed",
    coveredUntil: null,
    dataHash: H("a"),
    fileHash: H("b"),
    txHash: `0x${"1".repeat(64)}`,
    sealMode: "contract",
    sealedAt: "2026-02-01T03:00:00.000Z",
    ...over,
  };
}

describe.skipIf(!ready)("verifikasi publik dengan anvil", { timeout: 60_000 }, () => {
  let anvil: Anvil;
  let registry: Address;
  let writer: ChainGateway;
  let reader: ChainGateway;
  const env = () => ({ SEPOLIA_RPC_URL: anvil.url, PLATFORM_ADDRESS: account.address, TERA_CONTRACT_ADDRESS: registry });

  beforeAll(async () => {
    anvil = await startAnvil(anvilBin as string);
    await fund(anvil, account.address);
    registry = await deployRegistry(anvil, account, account.address);
    writer = new ChainGateway(
      loadChainEnv({ ...env(), PLATFORM_PRIVATE_KEY: KEY }, { allowLocalChain: true }),
      { sendLock: createMemoryLock(), pollingIntervalMs: 50 },
    );
    reader = createReadOnlyGateway(env(), { allowLocalChain: true, pollingIntervalMs: 50 });
    const sent = await writer.sendSeal({ mode: "contract", docId: "TERA-MATCH001", dataHash: H("a"), fileHash: H("b") });
    await anvil.client.waitForTransactionReceipt({ hash: sent.txHash });
  });

  afterAll(async () => {
    await anvil?.stop();
  });

  it("pembaca tidak butuh PLATFORM_PRIVATE_KEY dan akunnya bukan wallet platform", () => {
    const loaded = loadReadOnlyChain(env(), { allowLocalChain: true });
    expect(loaded.account.address).not.toBe(account.address);
    expect(loaded.secrets.join(" ")).not.toContain(KEY.slice(2));
    expect(() => loadReadOnlyChain({ SEPOLIA_RPC_URL: anvil.url })).toThrow(/PLATFORM_ADDRESS|TERA_CONTRACT_ADDRESS/);
  });

  it("cocok: field yang diizinkan saja, hash on-chain sama, tautan Etherscan dan alamat kontrak", async () => {
    const store = new MemoryVerifyStore();
    store.rows.set("TERA-MATCH001", sealedRow("TERA-MATCH001"));
    const v = new PublicVerifier({ store, chain: reader });
    const out = await v.verify("TERA-MATCH001");
    expect(out).toMatchObject({
      status: "match",
      docId: "TERA-MATCH001",
      kind: "monthly",
      periodLabel: "Januari 2026",
      dataHash: H("a"),
      fileHash: H("b"),
      contractAddress: getAddress(registry),
      etherscanUrl: `https://sepolia.etherscan.io/tx/0x${"1".repeat(64)}`,
      onChain: { dataHash: H("a"), fileHash: H("b") },
    });
    expect(out.onChain?.sealedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    for (const key of Object.keys(out)) expect(PUBLIC_KEYS).toContain(key);
    const json = JSON.stringify(out);
    for (const banned of ["business", "amount", "item", "transactions", "name", "email", "owner"]) {
      expect(json.toLowerCase()).not.toContain(banned);
    }
  });

  it("tidak cocok: hash di database berbeda dari blockchain", async () => {
    const store = new MemoryVerifyStore();
    store.rows.set("TERA-MATCH001", sealedRow("TERA-MATCH001", { dataHash: H("c") }));
    const out = await new PublicVerifier({ store, chain: reader }).verify("TERA-MATCH001");
    expect(out.status).toBe("mismatch");
    expect(out.onChain?.dataHash).toBe(H("a"));
  });

  it("tidak cocok: tersegel di database tetapi blockchain tidak punya catatan", async () => {
    const store = new MemoryVerifyStore();
    store.rows.set("TERA-NOCHAIN1", sealedRow("TERA-NOCHAIN1"));
    const out = await new PublicVerifier({ store, chain: reader }).verify("TERA-NOCHAIN1");
    expect(out.status).toBe("mismatch");
    expect(out.onChain).toBeNull();
  });

  it("pending: tanpa hash, tanpa hasil blockchain", async () => {
    const store = new MemoryVerifyStore();
    store.rows.set("TERA-PENDING1", sealedRow("TERA-PENDING1", { status: "pending", txHash: null, dataHash: null, fileHash: null, sealedAt: null }));
    const out = await new PublicVerifier({ store, chain: reader }).verify("TERA-PENDING1");
    expect(out).toEqual({ status: "pending", docId: "TERA-PENDING1", kind: "monthly", periodLabel: "Januari 2026", coveredUntilLabel: null });
  });

  it("tidak ditemukan: format salah dan docId tidak ada memberi jawaban yang sama persis", async () => {
    const store = new MemoryVerifyStore();
    const v = new PublicVerifier({ store, chain: reader });
    const answers = await Promise.all(
      ["TERA-ZZZZZZZZ", "tera-match001", "TERA-MATCH001 ", "TERA-MATCH00", "../etc", ""].map((d) => v.verify(d)),
    );
    for (const a of answers) expect(a).toEqual(NOT_FOUND);
  });

  it("mode tx-data: dibaca dari data transaksi dan pengirim platform", async () => {
    const sent = await writer.sendSeal({ mode: "tx-data", docId: "TERA-TXDATA01", dataHash: H("d"), fileHash: H("e") });
    await anvil.client.waitForTransactionReceipt({ hash: sent.txHash });
    const store = new MemoryVerifyStore();
    store.rows.set(
      "TERA-TXDATA01",
      sealedRow("TERA-TXDATA01", { sealMode: "tx-data", txHash: sent.txHash, dataHash: H("d"), fileHash: H("e"), kind: "annual", period: "2025" }),
    );
    const out = await new PublicVerifier({ store, chain: reader }).verify("TERA-TXDATA01");
    expect(out).toMatchObject({ status: "match", kind: "annual", periodLabel: "Tahun 2025", contractAddress: null });
  });

  it("blockchain tidak bisa dihubungi: status unavailable, bukan tidak cocok", async () => {
    const dead = createReadOnlyGateway({ ...env(), SEPOLIA_RPC_URL: "http://127.0.0.1:9" }, { allowLocalChain: true });
    const store = new MemoryVerifyStore();
    store.rows.set("TERA-MATCH001", sealedRow("TERA-MATCH001"));
    const errors: string[] = [];
    const out = await new PublicVerifier({ store, chain: dead, onError: (m) => errors.push(m) }).verify("TERA-MATCH001");
    expect(out.status).toBe("unavailable");
    expect(errors).toEqual(["verify: chain read failed"]);
  });

  it("hasil baca blockchain di-cache singkat", async () => {
    let calls = 0;
    const inner = http(anvil.url)({ chain: undefined, retryCount: 0 });
    const transport = custom({
      async request({ method, params }) {
        if (method === "eth_call") calls++;
        return inner.request({ method, params } as never);
      },
    });
    const counted = createReadOnlyGateway(env(), { allowLocalChain: true, transport });
    let now = 1_000;
    const store = new MemoryVerifyStore();
    store.rows.set("TERA-MATCH001", sealedRow("TERA-MATCH001"));
    const v = new PublicVerifier({ store, chain: counted, now: () => now, cacheTtlMs: 60_000 });
    await v.verify("TERA-MATCH001");
    await v.verify("TERA-MATCH001");
    expect(calls).toBe(1);
    now += 61_000;
    await v.verify("TERA-MATCH001");
    expect(calls).toBe(2);
  });

  it("cek data pemilik: cocok, lalu berbeda setelah data diubah; pending dan belum disegel", async () => {
    const store = new MemorySealStore();
    const business = { id: randomUUID(), ownerId: randomUUID(), name: "Usaha Uji" };
    store.businesses.push(business);
    const tx = (date: string, amount: number): MemoryTransaction => ({
      id: randomUUID(),
      business_id: business.id,
      period: date.slice(0, 7),
      trx_date: date,
      type: "in",
      channel: "cash",
      item: "Es teh",
      quantity: 1,
      amount,
      category: null,
      corrects_id: null,
      note: null,
      source: "manual",
      status: "confirmed",
      created_at: `${date}T03:00:00.000Z`,
    });
    store.transactions.push(tx("2026-03-02", 10_000), tx("2026-03-15", 20_000), {
      ...tx("2026-03-10", 6_000),
      type: "out",
      category: "hpp",
      item: "Gula aren",
    });
    const service = new SealService({
      store,
      files: new MemoryReportFiles(),
      chain: writer,
      settings: { mode: "contract", allowCurrentPeriod: false, pendingTimeoutMinutes: 30, receiptTimeoutMs: 5_000, appBaseUrl: "http://localhost:3000" },
      now: () => new Date("2026-12-09T05:00:00Z"), // after HASH_RULES_V4_SINCE: sealed under rules 4.0
      logger: { error: () => {}, warn: () => {} },
    });
    const sealed = await service.sealMonthly(business, null, "2026-03");
    expect(sealed.status).toBe("sealed");

    const ok = await checkMonthlyData({ store, chain: reader }, business.id, "2026-03");
    expect(ok).toMatchObject({ status: "match", docId: sealed.report.docId, onChain: sealed.report.dataHash });

    // Hash rules 4.0: the expense category is sealed too. Changing only the category is detected.
    const expense = store.transactions.find((t) => t.business_id === business.id && t.type === "out");
    if (expense) expense.category = "biaya_lain";
    const recategorized = await checkMonthlyData({ store, chain: reader }, business.id, "2026-03");
    expect(recategorized.status).toBe("mismatch");
    expect(recategorized.recomputed).not.toBe(sealed.report.dataHash);
    if (expense) expense.category = "hpp";
    expect((await checkMonthlyData({ store, chain: reader }, business.id, "2026-03")).status).toBe("match");

    const row = store.transactions.find((t) => t.business_id === business.id);
    if (row) row.amount += 1; // an edit that bypassed the lock
    const bad = await checkMonthlyData({ store, chain: reader }, business.id, "2026-03");
    expect(bad.status).toBe("mismatch");
    expect(bad.recomputed).not.toBe(sealed.report.dataHash);

    expect((await checkMonthlyData({ store, chain: reader }, business.id, "2026-04")).status).toBe("not-sealed");
    expect((await checkMonthlyData({ store, chain: reader }, business.id, "bukan-periode")).status).toBe("not-sealed");
    await store.insertPendingReport({
      docId: "TERA-PENDCHK1",
      businessId: business.id,
      kind: "monthly",
      period: "2026-05",
      coveredUntil: null,
      sealMode: "contract",
      submittedAt: new Date(),
    });
    expect((await checkMonthlyData({ store, chain: reader }, business.id, "2026-05")).status).toBe("pending");
  });

  it("cek data pemilik: laporan aturan 4.0 yang pengeluarannya kehilangan kategori menjadi mismatch, bukan galat", async () => {
    const store = new MemorySealStore();
    const business = { id: randomUUID(), ownerId: randomUUID(), name: "Usaha Uji" };
    store.businesses.push(business);
    const base = {
      business_id: business.id,
      period: "2026-06",
      channel: "cash",
      quantity: 1,
      corrects_id: null,
      note: null,
      source: "manual",
      status: "confirmed",
    };
    store.transactions.push(
      { ...base, id: randomUUID(), trx_date: "2026-06-02", type: "in", category: null, item: "Es teh", amount: 9_000, created_at: "2026-06-02T03:00:00.000Z" },
      { ...base, id: randomUUID(), trx_date: "2026-06-03", type: "out", category: "hpp", item: "Gula", amount: 4_000, created_at: "2026-06-03T03:00:00.000Z" },
    );
    const service = new SealService({
      store,
      files: new MemoryReportFiles(),
      chain: writer,
      settings: { mode: "contract", allowCurrentPeriod: false, pendingTimeoutMinutes: 30, receiptTimeoutMs: 5_000, appBaseUrl: "http://localhost:3000" },
      now: () => new Date("2026-12-09T05:00:00Z"),
      logger: { error: () => {}, warn: () => {} },
    });
    const sealed = await service.sealMonthly(business, null, "2026-06");
    expect((await checkMonthlyData({ store, chain: reader }, business.id, "2026-06")).status).toBe("match");
    const expense = store.transactions.find((t) => t.type === "out");
    if (expense) expense.category = null; // an edit that bypassed the lock and the database check
    expect(await checkMonthlyData({ store, chain: reader }, business.id, "2026-06")).toEqual({ status: "mismatch", docId: sealed.report.docId });
  });

  it("cek data pemilik: laporan yang disegel dengan aturan lama (3.0) menjawab legacy-rules tanpa menghitung ulang", async () => {
    const store = new MemorySealStore();
    const business = { id: randomUUID(), ownerId: randomUUID(), name: "Usaha Lama" };
    store.businesses.push(business);
    // A row from before migration 0009: 'out' without category (cannot be hashed under 4.0).
    store.transactions.push({
      id: randomUUID(),
      business_id: business.id,
      period: "2026-01",
      trx_date: "2026-01-05",
      type: "out",
      channel: "cash",
      category: null,
      item: "Beli gula",
      quantity: null,
      amount: 25_000,
      corrects_id: null,
      note: null,
      source: "sample",
      status: "confirmed",
      created_at: "2026-01-05T03:00:00.000Z",
    });
    const row = await store.insertPendingReport({
      docId: "TERA-LEGACY01",
      businessId: business.id,
      kind: "monthly",
      period: "2026-01",
      coveredUntil: null,
      sealMode: "contract",
      submittedAt: new Date("2026-12-07T12:55:00Z"),
    });
    await store.setPendingContent(row.id, "a".repeat(64), "b".repeat(64), `${business.id}/TERA-LEGACY01.pdf`);
    await store.updatePendingTx(row.id, `0x${"c".repeat(64)}`, new Date("2026-12-07T12:55:00Z"));
    const report = store.reports.find((r) => r.id === row.id);
    if (report) Object.assign(report, { status: "sealed", sealedAt: new Date("2026-12-07T12:56:12.624Z") });
    let listed = 0;
    store.onListTransactions = () => listed++;

    const result = await checkMonthlyData({ store, chain: reader }, business.id, "2026-01");
    expect(result).toEqual({ status: "legacy-rules", docId: "TERA-LEGACY01" });
    expect(listed).toBe(0); // nothing is recomputed, no hash error can surface
    expect(new Date("2026-12-07T12:56:12.624Z").getTime()).toBeLessThan(HASH_RULES_V4_SINCE.getTime());

    // The same report sealed after the cutover is recomputed (and differs, since the row cannot hash).
    if (report) Object.assign(report, { sealedAt: new Date(HASH_RULES_V4_SINCE.getTime() + 1) });
    expect((await checkMonthlyData({ store, chain: reader }, business.id, "2026-01")).status).toBe("mismatch");
  });
});

