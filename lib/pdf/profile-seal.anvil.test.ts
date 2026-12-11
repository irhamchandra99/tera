/**
 * Business profile in the sealed monthly PDF (TASKS langkah B3), through the real seal flow on a
 * local anvil node: the profile read at seal time is printed, NIB and coordinates are not, and
 * the order dataHash -> PDF -> fileHash is unchanged (dataHash equals lib/hash over the same rows,
 * fileHash equals the stored bytes). Skipped when anvil or the contract artifact is missing.
 */
import { randomUUID } from "node:crypto";
import type { Address } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadChainEnv } from "@/lib/chain/config";
import { ChainGateway, createMemoryLock } from "@/lib/chain/gateway";
import { deployRegistry, findAnvil, fund, hasArtifact, startAnvil, type Anvil } from "@/lib/chain/testing/anvil";
import { monthlyDataHash, sha256Bytes } from "@/lib/hash";
import { SealService } from "@/lib/seal/service";
import { MemoryReportFiles, MemorySealStore, type MemoryTransaction } from "@/lib/seal/store-memory";
import type { Business } from "@/lib/seal/types";
import { extractPages } from "./testing/extract-text";

const anvilBin = findAnvil();
const ready = Boolean(anvilBin) && hasArtifact();
const KEY = generatePrivateKey();
const account = privateKeyToAccount(KEY);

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

describe.skipIf(!ready)("profil usaha di PDF segel (anvil)", { timeout: 60_000 }, () => {
  let anvil: Anvil;
  let registry: Address;

  beforeAll(async () => {
    anvil = await startAnvil(anvilBin as string);
    await fund(anvil, account.address);
    registry = await deployRegistry(anvil, account, account.address);
  });

  afterAll(async () => {
    await anvil?.stop();
  });

  async function seal(business: Business & Record<string, unknown>) {
    const store = new MemorySealStore();
    store.businesses.push(business);
    store.transactions.push(tx(business.id, "2026-11-03"), tx(business.id, "2026-11-04", { type: "out", category: "hpp", amount: 4_000, item: "Gula" }));
    const files = new MemoryReportFiles();
    const chain = new ChainGateway(
      loadChainEnv(
        { SEAL_MODE: "contract", SEPOLIA_RPC_URL: anvil.url, PLATFORM_PRIVATE_KEY: KEY, PLATFORM_ADDRESS: account.address, TERA_CONTRACT_ADDRESS: registry },
        { allowLocalChain: true },
      ),
      { sendLock: createMemoryLock(), pollingIntervalMs: 50 },
    );
    const service = new SealService({
      store,
      files,
      chain,
      settings: { mode: "contract", allowCurrentPeriod: false, pendingTimeoutMinutes: 30, receiptTimeoutMs: 5_000, appBaseUrl: "http://localhost:3000" },
      now: () => new Date("2026-12-07T05:00:00.000Z"),
    });
    // The business object the route passes in is the one read from the store at seal time.
    const read = await store.findBusinessByOwner(business.ownerId);
    const out = await service.sealMonthly(read as Business, business.ownerId, "2026-11");
    expect(out.status).toBe("sealed");
    const r = out.report;
    const bytes = files.files.get(`${business.id}/${r.docId}.pdf`) as Uint8Array;
    const rows = await store.listConfirmedTransactions(business.id, "2026-11");
    const expected = await monthlyDataHash({ businessId: business.id, period: "2026-11", transactions: rows, coveredUntil: null });
    return { r, bytes, expectedDataHash: expected.dataHash, text: (await extractPages(bytes)).flat().join("\n") };
  }

  it("blok Profil usaha tercetak dari data saat segel; tanpa NIB dan koordinat; urutan hash tetap", async () => {
    const business = {
      id: randomUUID(),
      ownerId: randomUUID(),
      name: "Kedai Uji Profil",
      profile: {
        businessType: "kriya",
        address: "Jl. Uji No. 7",
        city: "Bantul",
        province: "DI Yogyakarta",
        phone: "+6281200000001",
        publicEmail: "uji@example.com",
        instagram: "kedai.uji",
        website: "https://example.com/uji",
        // Not part of BusinessPdfProfile: must never be printed even if present on the object.
        nib: "9876543210123",
        latitude: -7.888123,
        longitude: 110.333456,
      },
    } as unknown as Business & Record<string, unknown>;
    const { r, bytes, expectedDataHash, text } = await seal(business);

    expect(r.dataHash).toBe(expectedDataHash);
    expect(await sha256Bytes(bytes)).toBe(r.fileHash);

    expect(text).toContain("Profil usaha");
    for (const s of ["Kriya", "Jl. Uji No. 7", "Bantul, DI Yogyakarta", "+6281200000001", "uji@example.com", "@kedai.uji", "https://example.com/uji"]) {
      expect(text).toContain(s);
    }
    for (const s of ["9876543210123", "-7.888", "110.333", "NIB"]) expect(text).not.toContain(s);
  });

  it("usaha tanpa profil: tidak ada blok Profil usaha, segel tetap jalan", async () => {
    const { r, bytes, expectedDataHash, text } = await seal({ id: randomUUID(), ownerId: randomUUID(), name: "Kedai Tanpa Profil" });
    expect(r.dataHash).toBe(expectedDataHash);
    expect(await sha256Bytes(bytes)).toBe(r.fileHash);
    expect(text).not.toContain("Profil usaha");
  });
});
