/**
 * Seal flow against a local anvil node (SPEC 5, 5.2, 5.3, 11). Uses the TeraRegistry build
 * from contracts/out. No Sepolia, no database: the store and Storage are in memory.
 * Skipped when anvil or the contract artifact is missing.
 */
import { randomUUID } from "node:crypto";
import { custom, http, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { loadChainEnv } from "@/lib/chain/config";
import { ChainError } from "@/lib/chain/errors";
import { ChainGateway, createMemoryLock, noLock, type SendLock } from "@/lib/chain/gateway";
import { deployRegistry, findAnvil, fund, hasArtifact, startAnvil, type Anvil } from "@/lib/chain/testing/anvil";
import { sha256Bytes } from "@/lib/hash";
import { extractPages } from "@/lib/pdf/testing/extract-text";
import { SealError } from "./errors";
import { SealService, type SealLogger } from "./service";
import type { SealSettings } from "./settings";
import { MemoryReportFiles, MemorySealStore, type MemoryTransaction } from "./store-memory";
import type { Business } from "./types";

const anvilBin = findAnvil();
const ready = Boolean(anvilBin) && hasArtifact();
if (!ready) console.warn("[seal.anvil.test] anvil atau contracts/out tidak ditemukan; tes dilewati.");

const KEY = generatePrivateKey();
const KEY_HEX = KEY.slice(2).toLowerCase();
const account = privateKeyToAccount(KEY);
const NOW = new Date("2026-12-07T05:00:00.000Z"); // 12:00 WIB

let anvil: Anvil;
let registry: Address;
let otherRegistry: Address; // owned by someone else: every seal estimate reverts
const outputs: string[] = [];
const caught: unknown[] = [];

function env(contract: Address, mode = "contract"): Record<string, string> {
  return {
    SEAL_MODE: mode,
    SEPOLIA_RPC_URL: anvil.url,
    PLATFORM_PRIVATE_KEY: KEY,
    PLATFORM_ADDRESS: account.address,
    TERA_CONTRACT_ADDRESS: contract,
    SEAL_GAS_MARGIN_PERCENT: "20",
  };
}

function gateway(opts: { contract?: Address; sendLock?: SendLock; transport?: ReturnType<typeof custom> } = {}) {
  return new ChainGateway(loadChainEnv(env(opts.contract ?? registry), { allowLocalChain: true }), {
    sendLock: opts.sendLock ?? createMemoryLock(),
    transport: opts.transport,
    pollingIntervalMs: 50,
  });
}

function settings(over: Partial<SealSettings> = {}): SealSettings {
  return {
    mode: "contract",
    allowCurrentPeriod: false,
    pendingTimeoutMinutes: 30,
    receiptTimeoutMs: 5_000,
    appBaseUrl: "http://localhost:3000",
    ...over,
  };
}

interface Harness {
  store: MemorySealStore;
  files: MemoryReportFiles;
  chain: ChainGateway;
  service: SealService;
  business: Business;
  logs: { level: string; message: string; detail?: Record<string, unknown> }[];
  clock: { now: Date };
}

function tx(business: string, date: string, over: Partial<MemoryTransaction> = {}): MemoryTransaction {
  return {
    id: randomUUID(),
    business_id: business,
    period: date.slice(0, 7),
    trx_date: date,
    type: "in",
    channel: "cash",
    item: "Es teh",
    quantity: 2,
    amount: 10_000,
    category: null,
    corrects_id: null,
    note: null,
    source: "manual",
    status: "confirmed",
    created_at: `${date}T03:00:00.000Z`,
    ...over,
  };
}

function harness(
  opts: { settings?: Partial<SealSettings>; chain?: ChainGateway; store?: MemorySealStore; newDocId?: () => string } = {},
): Harness {
  const store = opts.store ?? new MemorySealStore();
  const business: Business = { id: randomUUID(), ownerId: randomUUID(), name: "Warung Contoh Fiktif" };
  store.businesses.push(business);
  const files = new MemoryReportFiles();
  const chain = opts.chain ?? gateway();
  const logs: Harness["logs"] = [];
  const logger: SealLogger = {
    error: (message, detail) => logs.push({ level: "error", message, detail }),
    warn: (message, detail) => logs.push({ level: "warn", message, detail }),
  };
  const clock = { now: NOW };
  const service = new SealService({
    store,
    files,
    chain,
    settings: settings(opts.settings),
    now: () => clock.now,
    logger,
    newDocId: opts.newDocId,
  });
  return { store, files, chain, service, business, logs, clock };
}

function addMonth(h: Harness, period: string, days = ["03", "15"]) {
  for (const d of days) h.store.transactions.push(tx(h.business.id, `${period}-${d}`));
  h.store.transactions.push(tx(h.business.id, `${period}-${days[0]}`, { type: "out", category: "hpp", amount: 4_000, item: "Gula" }));
  h.store.transactions.push(tx(h.business.id, `${period}-${days[0]}`, { type: "prive", amount: 1_000, item: "Ambil" }));
}

async function expectSealError(p: Promise<unknown>, code: string): Promise<SealError> {
  try {
    await p;
  } catch (error) {
    caught.push(error);
    expect(error).toBeInstanceOf(SealError);
    expect((error as SealError).code).toBe(code);
    return error as SealError;
  }
  throw new Error(`Diharapkan SealError ${code}`);
}

const nonceOf = () => anvil.client.getTransactionCount({ address: account.address, blockTag: "pending" });
const automine = (on: boolean) => anvil.rpc("evm_setAutomine", [on]);
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

describe.skipIf(!ready)("segel dengan anvil lokal", { timeout: 60_000 }, () => {
  beforeAll(async () => {
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        outputs.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a, (_k, v) => (typeof v === "bigint" ? v.toString() : v)))).join(" "));
      });
    }
    anvil = await startAnvil(anvilBin as string);
    await fund(anvil, account.address);
    registry = await deployRegistry(anvil, account, account.address);
    const stranger = privateKeyToAccount(generatePrivateKey());
    otherRegistry = await deployRegistry(anvil, account, stranger.address);
  });

  afterEach(async () => {
    await automine(true);
  });

  afterAll(async () => {
    await anvil?.stop();
    vi.restoreAllMocks();
  });

  it("segel bulanan sukses: pending lalu sealed, PDF tersimpan, periode terkunci, audit period_seal", async () => {
    const h = harness();
    addMonth(h, "2026-11");
    const out = await h.service.sealMonthly(h.business, h.business.ownerId, "2026-11");
    expect(out.status).toBe("sealed");
    const r = out.report;
    expect(r.docId).toMatch(/^TERA-[A-Z0-9]{8}$/);
    expect(r.coveredUntil).toBeNull();
    expect(r.sealMode).toBe("contract");

    const stored = h.files.files.get(`${h.business.id}/${r.docId}.pdf`);
    expect(stored).toBeDefined();
    expect(await sha256Bytes(stored as Uint8Array)).toBe(r.fileHash);

    const onChain = await h.chain.readContractSeal(r.docId);
    expect(onChain.dataHash).toBe(r.dataHash);
    expect(onChain.fileHash).toBe(r.fileHash);
    expect(onChain.sealedAt).toBeGreaterThan(0n);

    expect(await h.store.getPeriodStatus(h.business.id, "2026-11")).toBe("sealed");
    expect(h.store.dailyHashes.size).toBe(30);
    expect(h.store.audit).toHaveLength(1);
    expect(h.store.audit[0]).toMatchObject({ action: "period_seal", actorId: h.business.ownerId, entity: "reports" });
    expect(h.store.audit[0]?.after).toMatchObject({ doc_id: r.docId, data_hash: r.dataHash, tx_hash: r.txHash });

    // Gas = estimate * 120 / 100 from the node (never a fixed number).
    const sent = await anvil.client.getTransaction({ hash: r.txHash as Hex });
    expect(sent.gas).toBeGreaterThan(21_000n);

    // A second request for the same period is refused and sends nothing.
    const before = await nonceOf();
    await expectSealError(h.service.sealMonthly(h.business, h.business.ownerId, "2026-11"), "ALREADY_SEALED");
    expect(await nonceOf()).toBe(before);
  });

  it("aturan BR-09: periode berjalan ditolak, kecuali ALLOW_SEAL_CURRENT_PERIOD (covered_until)", async () => {
    const strict = harness();
    addMonth(strict, "2026-12", ["02", "05"]);
    await expectSealError(strict.service.sealMonthly(strict.business, null, "2026-12"), "PERIOD_NOT_ENDED");
    await expectSealError(strict.service.sealMonthly(strict.business, null, "2027-01"), "PERIOD_NOT_ENDED");
    await expectSealError(strict.service.sealMonthly(strict.business, null, "2026-10"), "NO_TRANSACTIONS");
    await expectSealError(strict.service.sealMonthly(strict.business, null, "2026-13"), "INVALID_PERIOD");

    const demo = harness({ settings: { allowCurrentPeriod: true } });
    addMonth(demo, "2026-12", ["02", "05"]);
    const out = await demo.service.sealMonthly(demo.business, null, "2026-12");
    expect(out.status).toBe("sealed");
    expect(out.report.coveredUntil).toBe("2026-12-07");
    expect(demo.store.dailyHashes.size).toBe(7);
  });

  it("aturan hash 4.0: periode dengan pengeluaran tanpa kategori ditolak SEAL_UNCATEGORIZED tanpa kirim apa pun", async () => {
    const h = harness();
    addMonth(h, "2026-09");
    // A row written before migration 0009: type 'out' without a category.
    h.store.transactions.push(tx(h.business.id, "2026-09-20", { type: "out", category: null, item: "Beli plastik", amount: 7_000 }));
    const before = await nonceOf();
    const e = await expectSealError(h.service.sealMonthly(h.business, null, "2026-09"), "SEAL_UNCATEGORIZED");
    expect(e.status).toBe(422);
    expect(e.message).toContain("1 pengeluaran pada September 2026");
    expect(e.message).toContain('"Beli plastik" (20 September 2026)');
    expect(e.message).not.toMatch(/HashInputError|category/);
    expect(await nonceOf()).toBe(before);
    expect(h.store.reports).toHaveLength(0);
    expect(h.files.files.size).toBe(0);
    expect(await h.store.getPeriodStatus(h.business.id, "2026-09")).toBeNull();

    // Once the owner picks a category the same period seals, and the category is in the hash.
    const row = h.store.transactions.find((t) => t.item === "Beli plastik");
    if (row) row.category = "biaya_lain";
    const out = await h.service.sealMonthly(h.business, null, "2026-09");
    expect(out.status).toBe("sealed");
    expect(h.store.dailyHashes.size).toBe(30);
    expect((await h.chain.readContractSeal(out.report.docId)).dataHash).toBe(out.report.dataHash);
  });

  it("aturan hash 4.0: baris tanpa kategori yang menyusup setelah periode dikunci tetap ditolak", async () => {
    const h = harness();
    addMonth(h, "2026-08");
    let reads = 0;
    h.store.onListTransactions = () => {
      reads++;
      // First read is the early check; the second runs under the pending row.
      if (reads === 2) h.store.transactions.push(tx(h.business.id, "2026-08-21", { type: "out", category: null, item: "Sisipan", amount: 1 }));
    };
    const before = await nonceOf();
    await expectSealError(h.service.sealMonthly(h.business, null, "2026-08"), "SEAL_UNCATEGORIZED");
    expect(await nonceOf()).toBe(before);
    expect(h.store.reports).toHaveLength(0);
    expect(h.files.files.size).toBe(0);
  });

  it("mode tx-data: hash di data transaksi dari dan ke PLATFORM_ADDRESS", async () => {
    const h = harness({ settings: { mode: "tx-data" } });
    addMonth(h, "2026-10");
    const out = await h.service.sealMonthly(h.business, null, "2026-10");
    expect(out.status).toBe("sealed");
    expect(out.report.sealMode).toBe("tx-data");
    const t = await anvil.client.getTransaction({ hash: out.report.txHash as Hex });
    expect(t.from.toLowerCase()).toBe(account.address.toLowerCase());
    expect(t.to?.toLowerCase()).toBe(account.address.toLowerCase());
    expect(t.value).toBe(0n);
    expect(t.input).toBe(`0x${out.report.dataHash}${out.report.fileHash}`);
    const read = await h.chain.readTxDataSeal(out.report.txHash as Hex);
    expect(read).toMatchObject({ status: "ok", dataHash: out.report.dataHash, fileHash: out.report.fileHash });
  });

  it("estimasi revert: transaksi tidak dikirim, file dihapus, periode tetap terbuka", async () => {
    const h = harness({ chain: gateway({ contract: otherRegistry }) });
    addMonth(h, "2026-11");
    const before = await nonceOf();
    await expectSealError(h.service.sealMonthly(h.business, null, "2026-11"), "SEAL_FAILED");
    expect(await nonceOf()).toBe(before);
    expect(h.store.reports).toHaveLength(0);
    expect(h.files.files.size).toBe(0);
    expect(await h.store.getPeriodStatus(h.business.id, "2026-11")).toBeNull();
    expect(h.logs.some((l) => l.message === "seal not sent")).toBe(true);
  });

  it("estimasi revert AlreadySealed di gateway: tidak ada transaksi terkirim", async () => {
    const chain = gateway();
    const req = { mode: "contract" as const, docId: "TERA-GATEWAY1", dataHash: "a".repeat(64), fileHash: "b".repeat(64) };
    await anvil.client.waitForTransactionReceipt({ hash: (await chain.sendSeal(req)).txHash });
    const before = await nonceOf();
    const error = await chain.sendSeal(req).catch((e: unknown) => e);
    caught.push(error);
    expect(error).toBeInstanceOf(ChainError);
    expect((error as ChainError).kind).toBe("estimate-reverted");
    expect((error as ChainError).revertName).toBe("AlreadySealed");
    expect(await nonceOf()).toBe(before);
  });

  it("receipt timeout: tetap pending, lalu rekonsiliasi menuntaskan segel tanpa kirim ulang", async () => {
    const h = harness({ settings: { receiptTimeoutMs: 400 } });
    addMonth(h, "2026-09");
    await automine(false);
    const first = await h.service.sealMonthly(h.business, h.business.ownerId, "2026-09");
    expect(first).toMatchObject({ status: "pending", canResend: false });
    expect(h.store.reports[0]?.status).toBe("pending");
    expect(h.store.reports[0]?.txHash).toBe(first.report.txHash);
    expect(await h.store.getPeriodStatus(h.business.id, "2026-09")).toBeNull();

    // Still in the mempool: reconciling keeps it pending and sends nothing.
    const again = await h.service.sealMonthly(h.business, h.business.ownerId, "2026-09");
    expect(again.status).toBe("pending");

    await anvil.rpc("evm_mine");
    const nonce = await nonceOf();
    const done = await h.service.sealMonthly(h.business, h.business.ownerId, "2026-09");
    expect(done.status).toBe("sealed");
    expect(done.report.txHash).toBe(first.report.txHash);
    expect(await nonceOf()).toBe(nonce);
    expect(await h.store.getPeriodStatus(h.business.id, "2026-09")).toBe("sealed");
    expect(h.store.audit.filter((a) => a.action === "period_seal")).toHaveLength(1);
  });

  it("timeout pending: kirim ulang hanya setelah SEAL_PENDING_TIMEOUT_MINUTES, docId dan PDF sama", async () => {
    const h = harness({ settings: { receiptTimeoutMs: 300 } });
    addMonth(h, "2026-08");
    await automine(false);
    const first = await h.service.sealMonthly(h.business, h.business.ownerId, "2026-08");
    expect(first.status).toBe("pending");
    await anvil.rpc("anvil_dropTransaction", [first.report.txHash]);

    h.clock.now = later(10);
    const early = await h.service.sealMonthly(h.business, h.business.ownerId, "2026-08");
    expect(early).toMatchObject({ status: "pending", canResend: false });
    await expectSealError(h.service.sealMonthly(h.business, h.business.ownerId, "2026-08", { resend: true }), "RESEND_NOT_ALLOWED");

    h.clock.now = later(31);
    const due = await h.service.sealMonthly(h.business, h.business.ownerId, "2026-08");
    expect(due).toMatchObject({ status: "pending", canResend: true });

    await automine(true);
    const filesBefore = new Map(h.files.files);
    const done = await h.service.sealMonthly(h.business, h.business.ownerId, "2026-08", { resend: true });
    expect(done.status).toBe("sealed");
    expect(done.report.docId).toBe(first.report.docId);
    expect(done.report.fileHash).toBe(first.report.fileHash);
    // Resent with the same nonce and fees, the signed bytes (and so the hash) may be identical;
    // what matters is that a new submission was recorded and mined.
    expect(done.report.submittedAt).toBe(later(31).toISOString());
    const receipt = await anvil.client.getTransactionReceipt({ hash: done.report.txHash as Hex });
    expect(receipt.status).toBe("success");
    expect(h.files.files).toEqual(filesBefore);
  });

  it("segel ganda dengan hash sama (transaksi lama ternyata tercatat) dianggap sukses idempoten", async () => {
    const h = harness({ settings: { receiptTimeoutMs: 300 } });
    addMonth(h, "2026-07");
    await automine(false);
    const first = await h.service.sealMonthly(h.business, null, "2026-07");
    await anvil.rpc("anvil_dropTransaction", [first.report.txHash]);
    await automine(true);
    // The same seal lands on chain by another path (e.g. the old transaction was rebroadcast).
    await h.chain.sendSeal({ mode: "contract", docId: first.report.docId, dataHash: first.report.dataHash as string, fileHash: first.report.fileHash as string });

    const before = await nonceOf();
    h.clock.now = later(31);
    const done = await h.service.sealMonthly(h.business, null, "2026-07", { resend: true });
    expect(done.status).toBe("sealed");
    expect(done.report.docId).toBe(first.report.docId);
    expect(await nonceOf()).toBe(before);
  });

  it("segel ganda dengan hash berbeda: SEAL_CONFLICT, laporan pending dan file dibersihkan", async () => {
    const h = harness({ settings: { receiptTimeoutMs: 300 } });
    addMonth(h, "2026-06");
    await automine(false);
    const first = await h.service.sealMonthly(h.business, null, "2026-06");
    await anvil.rpc("anvil_dropTransaction", [first.report.txHash]);
    await automine(true);
    await h.chain.sendSeal({ mode: "contract", docId: first.report.docId, dataHash: "c".repeat(64), fileHash: "d".repeat(64) });

    h.clock.now = later(31);
    await expectSealError(h.service.sealMonthly(h.business, null, "2026-06", { resend: true }), "SEAL_CONFLICT");
    expect(h.store.reports).toHaveLength(0);
    expect(h.files.files.size).toBe(0);
    expect(await h.store.getPeriodStatus(h.business.id, "2026-06")).toBeNull();
    const log = h.logs.find((l) => l.message === "SEAL_CONFLICT");
    expect(log?.detail).toMatchObject({
      docId: first.report.docId,
      sent: { dataHash: first.report.dataHash, fileHash: first.report.fileHash },
      onChain: { dataHash: "c".repeat(64), fileHash: "d".repeat(64) },
    });

    // A new attempt after a definite failure uses a new docId (SPEC 5 step 10).
    const retry = await h.service.sealMonthly(h.business, null, "2026-06");
    expect(retry.status).toBe("sealed");
    expect(retry.report.docId).not.toBe(first.report.docId);
  });

  it("docId tidak valid ditolak di setiap titik masuk", async () => {
    const h = harness({ newDocId: () => "tera-abcdefgh" });
    addMonth(h, "2026-05");
    const before = await nonceOf();
    await expectSealError(h.service.sealMonthly(h.business, null, "2026-05"), "INVALID_DOC_ID");
    expect(await nonceOf()).toBe(before);
    expect(h.files.files.size).toBe(0);

    for (const bad of ["tera-ABCDEFGH", "TERA-ABCDEFG", " TERA-ABCDEFGH", "TERA-ABCDEFGH ", "TERA-ABCDEFGHI", "XERA-ABCDEFGH"]) {
      const e1 = await h.chain
        .sendSeal({ mode: "contract", docId: bad, dataHash: "a".repeat(64), fileHash: "b".repeat(64) })
        .catch((e: unknown) => e);
      const e2 = await h.chain.readContractSeal(bad).catch((e: unknown) => e);
      caught.push(e1, e2);
      expect((e1 as ChainError).kind).toBe("invalid-input");
      expect((e2 as ChainError).kind).toBe("invalid-input");
    }
    expect(await nonceOf()).toBe(before);
  });

  it("dua segel bersamaan dengan kunci kirim: keduanya sukses dengan nonce berbeda", async () => {
    const lock = createMemoryLock();
    const chain = gateway({ sendLock: lock });
    const store = new MemorySealStore();
    const a = harness({ chain, store });
    const b = harness({ chain, store });
    addMonth(a, "2026-04");
    addMonth(b, "2026-04");
    const [ra, rb] = await Promise.all([
      a.service.sealMonthly(a.business, null, "2026-04"),
      b.service.sealMonthly(b.business, null, "2026-04"),
    ]);
    expect(ra.status).toBe("sealed");
    expect(rb.status).toBe("sealed");
    const [ta, tb] = await Promise.all([
      anvil.client.getTransaction({ hash: ra.report.txHash as Hex }),
      anvil.client.getTransaction({ hash: rb.report.txHash as Hex }),
    ]);
    expect(ta.nonce).not.toBe(tb.nonce);
  });

  it("tanpa kunci, nonce bentrok sekali lalu dicoba ulang satu kali: keduanya sukses", async () => {
    // Both senders must read the same pending nonce. The transport holds both eth_estimateGas
    // replies until both arrived, then holds the next two eth_getTransactionCount replies the
    // same way, so both sends use the same nonce and one of them hits a real nonce conflict.
    const inner = http(anvil.url)({ chain: undefined, retryCount: 0 });
    function barrier(size: number) {
      let left = size;
      let release: () => void = () => {};
      const opened = new Promise<void>((resolve) => (release = resolve));
      return {
        get active() {
          return left > 0;
        },
        async pass() {
          left--;
          if (left === 0) release();
          await opened;
        },
      };
    }
    const estimateBarrier = barrier(2);
    const nonceBarrier = barrier(2);
    let estimatesDone = 0;
    let sends = 0;
    let sendErrors = 0;
    const transport = custom({
      async request({ method, params }) {
        const holdNonce = method === "eth_getTransactionCount" && estimatesDone >= 2 && nonceBarrier.active;
        if (method === "eth_sendRawTransaction") sends++;
        let result: unknown;
        try {
          result = await inner.request({ method, params } as never);
        } catch (error) {
          if (method === "eth_sendRawTransaction") sendErrors++;
          throw error;
        }
        if (method === "eth_estimateGas" && estimateBarrier.active) {
          await estimateBarrier.pass();
          estimatesDone++;
        }
        if (holdNonce) await nonceBarrier.pass();
        return result;
      },
    });
    const chain = gateway({ sendLock: noLock, transport });
    const store = new MemorySealStore();
    const a = harness({ chain, store });
    const b = harness({ chain, store });
    addMonth(a, "2026-03");
    addMonth(b, "2026-03");
    const [ra, rb] = await Promise.all([
      a.service.sealMonthly(a.business, null, "2026-03"),
      b.service.sealMonthly(b.business, null, "2026-03"),
    ]);
    expect(ra.status).toBe("sealed");
    expect(rb.status).toBe("sealed");
    const [ta, tb] = await Promise.all([
      anvil.client.getTransaction({ hash: ra.report.txHash as Hex }),
      anvil.client.getTransaction({ hash: rb.report.txHash as Hex }),
    ]);
    expect(ta.nonce).not.toBe(tb.nonce);
    expect(nonceBarrier.active).toBe(false);
    expect(sendErrors).toBe(1); // exactly one nonce conflict
    expect(sends).toBe(3); // two first sends plus exactly one retry
  });

  it("menolak node dengan chain id selain yang diizinkan", async () => {
    const loaded = loadChainEnv(env(registry)); // Sepolia expected, anvil answers 31337
    const chain = new ChainGateway(loaded, { transport: http(anvil.url), pollingIntervalMs: 50 });
    const before = await nonceOf();
    const error = await chain
      .sendSeal({ mode: "contract", docId: "TERA-CHAINID1", dataHash: "a".repeat(64), fileHash: "b".repeat(64) })
      .catch((e: unknown) => e);
    caught.push(error);
    expect((error as ChainError).kind).toBe("wrong-chain");
    expect(await nonceOf()).toBe(before);
  });

  it("segel tahunan: ANNUAL_NOT_READY menyebut bulan, lalu sukses dengan year_seal", async () => {
    const h = harness();
    addMonth(h, "2025-01");
    addMonth(h, "2025-03");
    addMonth(h, "2025-07");
    const e0 = await expectSealError(h.service.sealAnnual(h.business, null, "2025"), "ANNUAL_NOT_READY");
    expect(e0.message).toBe("Bulan Januari, Maret, dan Juli 2025 belum disegel. Segel dulu laporan bulanannya.");

    await h.service.sealMonthly(h.business, null, "2025-01");
    await h.service.sealMonthly(h.business, null, "2025-07");
    const e1 = await expectSealError(h.service.sealAnnual(h.business, null, "2025"), "ANNUAL_NOT_READY");
    expect(e1.message).toBe("Bulan Maret 2025 belum disegel. Segel dulu laporan bulanannya.");

    await h.service.sealMonthly(h.business, null, "2025-03");
    const out = await h.service.sealAnnual(h.business, h.business.ownerId, "2025");
    expect(out.status).toBe("sealed");
    expect(out.report.kind).toBe("annual");
    expect(out.report.period).toBe("2025");
    expect(out.report.coveredUntil).toBeNull();
    expect(h.store.audit.at(-1)).toMatchObject({ action: "year_seal", actorId: h.business.ownerId });
    expect(h.store.periods.has(`${h.business.id}|2025`)).toBe(false);
    const onChain = await h.chain.readContractSeal(out.report.docId);
    expect(onChain.dataHash).toBe(out.report.dataHash);
    await expectSealError(h.service.sealAnnual(h.business, null, "2025"), "ALREADY_SEALED");

    // Year not ended: refused unless ALLOW_SEAL_CURRENT_PERIOD.
    await expectSealError(h.service.sealAnnual(h.business, null, "2026"), "ANNUAL_NOT_READY");
    const empty = harness({ settings: { allowCurrentPeriod: true } });
    const e2 = await expectSealError(empty.service.sealAnnual(empty.business, null, "2026"), "ANNUAL_NOT_READY");
    expect(e2.message).toContain("Belum ada laporan bulanan tersegel");
  });

  it("segel tahunan berjalan (ALLOW_SEAL_CURRENT_PERIOD) memakai covered_until hari ini", async () => {
    const h = harness({ settings: { allowCurrentPeriod: true } });
    addMonth(h, "2026-02");
    addMonth(h, "2026-12", ["01", "04"]);
    await h.service.sealMonthly(h.business, null, "2026-02");
    await h.service.sealMonthly(h.business, null, "2026-12");
    const out = await h.service.sealAnnual(h.business, null, "2026");
    expect(out.status).toBe("sealed");
    expect(out.report.coveredUntil).toBe("2026-12-07");
  });

  it("segel tahunan ditolak ANNUAL_DATA_MISMATCH bila data bulan tersegel berubah", async () => {
    const h = harness();
    addMonth(h, "2025-05");
    await h.service.sealMonthly(h.business, null, "2025-05");
    const row = h.store.transactions.find((t) => t.business_id === h.business.id);
    if (row) row.amount += 1; // simulate a database edit that bypassed the lock
    const before = await nonceOf();
    await expectSealError(h.service.sealAnnual(h.business, null, "2025"), "ANNUAL_DATA_MISMATCH");
    expect(await nonceOf()).toBe(before);
  });

  it("segel tahunan ditolak ANNUAL_DATA_MISMATCH bila bulan tersegel memuat pengeluaran tanpa kategori (aturan lama)", async () => {
    const h = harness();
    addMonth(h, "2025-07");
    await h.service.sealMonthly(h.business, null, "2025-07");
    const row = h.store.transactions.find((t) => t.business_id === h.business.id && t.type === "out");
    if (row) row.category = null; // what a month sealed under hash rules 3.0 looks like
    const before = await nonceOf();
    const e = await expectSealError(h.service.sealAnnual(h.business, null, "2025"), "ANNUAL_DATA_MISMATCH");
    expect(e.message).toContain("Juli 2025 disegel dengan aturan lama");
    expect(await nonceOf()).toBe(before);
  });

  describe("baris pending sebelum kirim (migrasi 0007)", () => {
    it("tulis transaksi bersamaan saat penyegelan ditolak; segel memakai data yang terkunci", async () => {
      const h = harness();
      addMonth(h, "2025-09");
      const attempts: string[] = [];
      h.store.onListTransactions = (businessId, prefix) => {
        if (prefix !== "2025-09" || attempts.length > 0) return;
        if (!h.store.reports.some((r) => r.period === "2025-09")) return; // early check, before the row
        try {
          h.store.writeTransaction(tx(businessId, "2025-09-20", { item: "Saat segel" }));
          attempts.push("diterima");
        } catch (error) {
          attempts.push((error as Error).message);
        }
      };
      const out = await h.service.sealMonthly(h.business, null, "2025-09");
      expect(attempts).toEqual(["TERA_PERIOD_PENDING"]);
      expect(out.status).toBe("sealed");
      expect(h.store.transactions.some((t) => t.item === "Saat segel")).toBe(false);
    });

    it("data berubah di sela hash dan kirim: SEAL_DATA_CHANGED, tidak ada catatan on-chain yatim", async () => {
      const issued: string[] = [];
      let n = 0;
      const h = harness({
        newDocId: () => {
          const id = `TERA-DCHG${String(++n).padStart(4, "0")}`;
          issued.push(id);
          return id;
        },
      });
      addMonth(h, "2025-10");
      let reads = 0;
      h.store.onListTransactions = (_b, prefix) => {
        if (prefix !== "2025-10") return;
        reads++;
        // Read 1: early check. Read 2: hash. Read 3: verification. A writer that passed the
        // trigger before the row existed commits between hash and verification.
        if (reads === 3) {
          const row = h.store.transactions.find((t) => t.business_id === h.business.id && t.period === "2025-10");
          if (row) row.amount += 500;
        }
      };
      const before = await nonceOf();
      await expectSealError(h.service.sealMonthly(h.business, null, "2025-10"), "SEAL_DATA_CHANGED");
      expect(await nonceOf()).toBe(before);
      expect(h.store.reports).toHaveLength(0);
      expect(h.files.files.size).toBe(0);
      expect(issued).toHaveLength(1);
      expect((await h.chain.readContractSeal(issued[0] as string)).sealedAt).toBe(0n);

      h.store.onListTransactions = null;
      const retry = await h.service.sealMonthly(h.business, null, "2025-10");
      expect(retry.status).toBe("sealed");
      expect(retry.report.docId).not.toBe(issued[0]);
    });

    it("gagal sebelum kirim (unggah PDF) membersihkan baris pending", async () => {
      const h = harness();
      addMonth(h, "2025-11");
      h.files.upload = async () => {
        throw new Error("storage down");
      };
      const before = await nonceOf();
      await expectSealError(h.service.sealMonthly(h.business, null, "2025-11"), "STORAGE_FAILED");
      expect(await nonceOf()).toBe(before);
      expect(h.store.reports).toHaveLength(0);
      h.store.writeTransaction(tx(h.business.id, "2025-11-28")); // the period is open again
    });

    it("baris pending terbengkalai tanpa hash dihapus, lalu segel baru berjalan", async () => {
      const h = harness();
      addMonth(h, "2025-12");
      await h.store.insertPendingReport({
        docId: "TERA-ABANDON1",
        businessId: h.business.id,
        kind: "monthly",
        period: "2025-12",
        coveredUntil: null,
        sealMode: "contract",
        submittedAt: NOW,
      });
      expect(() => h.store.writeTransaction(tx(h.business.id, "2025-12-30"))).toThrow("TERA_PERIOD_PENDING");
      const out = await h.service.sealMonthly(h.business, null, "2025-12");
      expect(out.status).toBe("sealed");
      expect(out.report.docId).not.toBe("TERA-ABANDON1");
      expect(h.logs.some((l) => l.message.startsWith("abandoned pending row removed"))).toBe(true);
    });

    it("terkirim tetapi tx_hash belum tersimpan: ditemukan lewat getSeal dan log Sealed", async () => {
      const h = harness();
      addMonth(h, "2024-01");
      const row = await h.store.insertPendingReport({
        docId: "TERA-NOHASH01",
        businessId: h.business.id,
        kind: "monthly",
        period: "2024-01",
        coveredUntil: null,
        sealMode: "contract",
        submittedAt: NOW,
      });
      await h.store.setPendingContent(row.id, "e".repeat(64), "f".repeat(64), `${h.business.id}/TERA-NOHASH01.pdf`);
      const sent = await h.chain.sendSeal({ mode: "contract", docId: "TERA-NOHASH01", dataHash: "e".repeat(64), fileHash: "f".repeat(64) });
      await anvil.client.waitForTransactionReceipt({ hash: sent.txHash });

      const before = await nonceOf();
      const out = await h.service.sealMonthly(h.business, h.business.ownerId, "2024-01");
      expect(out.status).toBe("sealed");
      expect(out.report.docId).toBe("TERA-NOHASH01");
      expect(out.report.txHash).toBe(sent.txHash);
      expect(await nonceOf()).toBe(before);
    });

    it("hash tersimpan, tidak ada di chain: menunggu, lalu boleh kirim ulang setelah batas waktu", async () => {
      const h = harness();
      addMonth(h, "2024-02");
      const row = await h.store.insertPendingReport({
        docId: "TERA-NOHASH02",
        businessId: h.business.id,
        kind: "monthly",
        period: "2024-02",
        coveredUntil: null,
        sealMode: "contract",
        submittedAt: NOW,
      });
      await h.store.setPendingContent(row.id, "1".repeat(64), "2".repeat(64), `${h.business.id}/TERA-NOHASH02.pdf`);
      expect(await h.service.sealMonthly(h.business, null, "2024-02")).toMatchObject({ status: "pending", canResend: false });
      h.clock.now = later(31);
      expect(await h.service.sealMonthly(h.business, null, "2024-02")).toMatchObject({ status: "pending", canResend: true });
      const done = await h.service.sealMonthly(h.business, null, "2024-02", { resend: true });
      expect(done.status).toBe("sealed");
      expect(done.report.docId).toBe("TERA-NOHASH02");
      expect((await h.chain.readContractSeal("TERA-NOHASH02")).dataHash).toBe("1".repeat(64));
    });
  });

  it("PDF tersimpan saat segel memuat transaksi, saldo kas, saluran, jaringan, dan kontrak (Tahap 6)", async () => {
    const h = harness();
    h.business.openingCash = 500_000;
    h.store.transactions.push(tx(h.business.id, "2025-05-20", { amount: 200_000 })); // before the period
    h.store.transactions.push(tx(h.business.id, "2025-06-03", { item: "Kopi susu gula aren", amount: 60_000, channel: "qris" }));
    h.store.transactions.push(tx(h.business.id, "2025-06-04", { type: "out", category: "hpp", item: "Beli gula", amount: 25_000, channel: "transfer" }));
    h.store.transactions.push(tx(h.business.id, "2025-06-05", { type: "prive", item: "Ambil pribadi", amount: 10_000 }));
    const out = await h.service.sealMonthly(h.business, null, "2025-06");
    expect(out.status).toBe("sealed");
    const stored = h.files.files.get(`${h.business.id}/${out.report.docId}.pdf`) as Uint8Array;
    const text = (await extractPages(stored)).flat().join("\n");
    for (const expected of [
      out.report.docId,
      "Kopi susu gula aren",
      "Beli gula",
      "Ambil pribadi",
      "Rp60.000",
      "Rp700.000", // saldo awal = 500.000 + 200.000
      "Rp725.000", // saldo akhir = 700.000 + 60.000 - 25.000 - 10.000
      // Cost analysis from the same hashed rows (pdfDetails passes category): HPP 25.000, no fixed cost.
      "Analisis biaya (estimasi)",
      "BEP belum bisa dihitung karena belum ada biaya tetap bulan ini.",
      "Jaringan uji lokal (chain id 31337)",
      registry,
      out.report.dataHash as string,
    ]) {
      expect(text.toLowerCase()).toContain(expected.toLowerCase());
    }
    // The stored bytes are what fileHash covers.
    expect(await sha256Bytes(stored)).toBe(out.report.fileHash);
  });

  it("kunci privat tidak pernah muncul di log, galat, atau hasil", async () => {
    const h = harness();
    addMonth(h, "2026-01");
    const out = await h.service.sealMonthly(h.business, null, "2026-01");
    const haystack = [
      ...outputs,
      ...caught.map((e) => (e instanceof Error ? `${e.message} ${(e as ChainError).detail ?? ""} ${e.stack ?? ""}` : String(e))),
      JSON.stringify(out),
      JSON.stringify(h.logs),
      JSON.stringify(h.chain.config, (_k, v) => (typeof v === "bigint" ? v.toString() : v)),
    ]
      .join("\n")
      .toLowerCase();
    expect(caught.length).toBeGreaterThan(5);
    expect(haystack).not.toContain(KEY_HEX);
  });
});
