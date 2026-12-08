import { describe, expect, it } from "vitest";
import { HashInputError } from "./canonicalize";
import { type AnnualInput, type LedgerRow, annualDataHash, dailyChain, genesis, monthlyDataHash } from "./chain";
import { BUSINESS_ID, V3_ROWS, v8Input } from "./vectors";

const OTHER_BUSINESS = "8e2a1d3f-9c4b-4d6e-8f7a-2b3c4d5e6f70";

function tx(id: number, trx_date: string, patch: Partial<LedgerRow> = {}): LedgerRow {
  return {
    id: `c0000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
    type: "in",
    item: `Barang ${id}`,
    quantity: 1,
    amount: 10000 * id,
    channel: "cash",
    category: null,
    corrects_id: null,
    note: null,
    source: "manual",
    created_at: `${trx_date}T0${id % 10}:00:00.000Z`,
    trx_date,
    status: "confirmed",
    ...patch,
  };
}

const MARCH: LedgerRow[] = [tx(1, "2026-03-01"), tx(2, "2026-03-03"), tx(3, "2026-03-03"), tx(4, "2026-03-20")];

function month(rows: readonly LedgerRow[], businessId = BUSINESS_ID, coveredUntil: string | null = null) {
  return monthlyDataHash({ businessId, period: "2026-03", transactions: rows, coveredUntil });
}

describe("daily chain and monthly dataHash (SPEC 3.2, 3.3, 3.7)", () => {
  it("gives the same hash for any input order", async () => {
    const a = await month(MARCH);
    const b = await month([...MARCH].reverse());
    expect(b.dataHash).toBe(a.dataHash);
  });

  it("includes days without transactions in the chain", async () => {
    const { daily } = await month(MARCH);
    expect(daily).toHaveLength(31);
    expect(daily[1]?.canon).toBe('{"d":"2026-03-02","t":[]}');
  });

  it("starts the chain at the genesis string", async () => {
    const { daily } = await month(MARCH);
    expect(daily[0]?.prev).toBe(genesis(BUSINESS_ID, "2026-03"));
    expect(daily[0]?.prev).toBe(`GENESIS|${BUSINESS_ID}|2026-03`);
  });

  it("changing a day-3 transaction changes day 3 and every later day only", async () => {
    const before = await month(MARCH);
    const changed = MARCH.map((r) => (r.id === MARCH[1]?.id ? { ...r, amount: r.amount + 1 } : r));
    const after = await month(changed);
    expect(after.daily[0]?.hash).toBe(before.daily[0]?.hash);
    expect(after.daily[1]?.hash).toBe(before.daily[1]?.hash);
    for (let i = 2; i < 31; i++) expect(after.daily[i]?.hash).not.toBe(before.daily[i]?.hash);
    expect(after.dataHash).not.toBe(before.dataHash);
  });

  it("gives different hashes to two businesses with identical data", async () => {
    expect((await month(MARCH, OTHER_BUSINESS)).dataHash).not.toBe((await month(MARCH)).dataHash);
  });

  it("ignores draft rows and extra columns (derived values, display status)", async () => {
    const base = await month(MARCH);
    const withExtras = MARCH.map((r) => ({ ...r, business_name: "Toko X", total_display: "Rp10.000", period: "2026-03" }));
    const withDraft = [...withExtras, tx(9, "2026-03-05", { status: "draft" })];
    expect((await month(withDraft)).dataHash).toBe(base.dataHash);
  });

  it("rejects unknown status, rows outside the period, and duplicate ids", async () => {
    await expect(month([tx(1, "2026-03-01", { status: "deleted" })])).rejects.toThrow(HashInputError);
    await expect(month([tx(1, "2026-04-01")])).rejects.toThrow(HashInputError);
    await expect(month([tx(1, "2026-03-01"), tx(1, "2026-03-02")])).rejects.toThrow(HashInputError);
  });

  it("handles a 28-day February (V3 rows)", async () => {
    const { daily } = await monthlyDataHash({
      businessId: BUSINESS_ID,
      period: "2026-02",
      transactions: V3_ROWS,
      coveredUntil: null,
    });
    expect(daily).toHaveLength(28);
  });
});

describe("partial period with coveredUntil (SPEC 3.3 UNTIL form)", () => {
  it("stops the chain at coveredUntil and differs from the full form", async () => {
    const rows = MARCH.filter((r) => r.trx_date <= "2026-03-10");
    const partial = await month(rows, BUSINESS_ID, "2026-03-10");
    const full = await month(rows);
    expect(partial.daily).toHaveLength(10);
    expect(partial.dataHash).not.toBe(full.dataHash);
  });

  it("changes when coveredUntil moves by one day", async () => {
    const rows = MARCH.filter((r) => r.trx_date <= "2026-03-10");
    const a = await month(rows, BUSINESS_ID, "2026-03-10");
    const b = await month(rows, BUSINESS_ID, "2026-03-11");
    expect(a.dataHash).not.toBe(b.dataHash);
  });

  it("rejects transactions after coveredUntil", async () => {
    await expect(month(MARCH, BUSINESS_ID, "2026-03-10")).rejects.toThrow(HashInputError);
  });

  it("rejects coveredUntil on the last day or outside the period", async () => {
    await expect(month(MARCH, BUSINESS_ID, "2026-03-31")).rejects.toThrow(HashInputError);
    await expect(month([], BUSINESS_ID, "2026-04-01")).rejects.toThrow(HashInputError);
    await expect(month([], BUSINESS_ID, "2026-3-10")).rejects.toThrow(HashInputError);
  });
});

describe("dailyChain input checks", () => {
  it("rejects a bad business id and a bad period", async () => {
    await expect(
      dailyChain({ businessId: "x", period: "2026-03", transactions: [], coveredUntil: null }),
    ).rejects.toThrow(HashInputError);
    await expect(
      dailyChain({ businessId: BUSINESS_ID, period: "2026-13", transactions: [], coveredUntil: null }),
    ).rejects.toThrow(HashInputError);
  });
});

describe("annual dataHash (SPEC 3.8)", () => {
  const base: AnnualInput = v8Input("2".repeat(64));

  it("gives the same hash for any month order", async () => {
    const reversed = { ...base, months: [...base.months].reverse() };
    expect(await annualDataHash(reversed)).toBe(await annualDataHash(base));
  });

  it.each<[string, Partial<AnnualInput>]>([
    ["no months", { months: [] }],
    ["month outside the year", { months: [{ period: "2025-12", data_hash: "1".repeat(64) }] }],
    [
      "duplicate month",
      {
        months: [
          { period: "2026-01", data_hash: "1".repeat(64) },
          { period: "2026-01", data_hash: "2".repeat(64) },
        ],
      },
    ],
    ["bad data_hash", { months: [{ period: "2026-01", data_hash: "XYZ" }] }],
    ["net_profit mismatch", { summary: { ...v8Input("2".repeat(64)).summary, net_profit: 1 } }],
    ["negative total", { summary: { ...v8Input("2".repeat(64)).summary, total_prive: -1 } }],
    ["float total", { summary: { ...v8Input("2".repeat(64)).summary, transaction_count: 1.5 } }],
    ["coveredUntil on 31 Dec", { coveredUntil: "2026-12-31" }],
    ["coveredUntil in another year", { coveredUntil: "2027-01-05" }],
    ["month after coveredUntil", { coveredUntil: "2026-02-15" }],
    ["bad year", { year: "26" }],
  ])("rejects %s", async (_name, patch) => {
    await expect(annualDataHash({ ...base, ...patch })).rejects.toThrow(HashInputError);
  });

  it("allows a negative net_profit", async () => {
    const loss = { ...base, summary: { ...base.summary, total_in: 1000, total_out: 3000, net_profit: -2000 } };
    await expect(annualDataHash(loss)).resolves.toMatch(/^[0-9a-f]{64}$/);
  });
});
