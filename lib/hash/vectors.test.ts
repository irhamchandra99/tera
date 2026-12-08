/**
 * Golden vectors V1-V15 (SPEC 11.1, hash rules version 4.0). The expected values in vectors.json are frozen and
 * copied into SPEC 11.1. If a test here fails, the hashing rules changed: stop and ask,
 * do not regenerate vectors.json.
 */
import { describe, expect, it } from "vitest";
import {
  HashInputError,
  type LedgerRow,
  type TransactionInput,
  annualCanonicalJson,
  annualDataHash,
  canonicalTime,
  canonicalTransaction,
  canonicalTransactionJson,
  monthlyDataHash,
  sha256Hex,
  toBytes32,
} from "./index";
import * as v from "./vectors";
import expected from "./vectors.json";

const txHash = (t: TransactionInput) => sha256Hex(canonicalTransactionJson(t));

function monthly(period: string, rows: readonly LedgerRow[], coveredUntil: string | null = null, businessId = v.BUSINESS_ID) {
  return monthlyDataHash({ businessId, period, transactions: rows, coveredUntil });
}

describe("golden vectors (SPEC 11.1)", () => {
  it("V1: single transaction equals the SPEC 3.0 example", async () => {
    expect(canonicalTransactionJson(v.V1_TX)).toBe(v.V1_CANONICAL);
    expect(expected.V1.canonical).toBe(v.V1_CANONICAL);
    expect(await txHash(v.V1_TX)).toBe(expected.V1.hash);
  });

  it("V2: day order is created_at, then id; daily hash frozen", async () => {
    const { daily } = await monthly(v.V2_PERIOD, v.V2_ROWS);
    const day = daily[0]!;
    expect(day.date).toBe(v.V2_DATE);
    expect((JSON.parse(day.canon) as { t: { id: string }[] }).t.map((t) => t.id)).toEqual(v.V2_EXPECTED_ORDER);
    expect(day.canon).toBe(expected.V2.dayCanon);
    expect(day.hash).toBe(expected.V2.dailyHash);
  });

  it("V3: 28-day February, transactions on the 2nd and 27th", async () => {
    const result = await monthly(v.V3_PERIOD, v.V3_ROWS);
    expect(result.daily.map((d) => d.hash)).toEqual(expected.V3.daily);
    expect(result.dataHash).toBe(expected.V3.dataHash);
  });

  it("V4: raw text hashes the same as its normalised twin", async () => {
    expect(await txHash(v.V4A_RAW)).toBe(expected.V4.a);
    expect(await txHash(v.V4A_NORMALIZED)).toBe(expected.V4.a);
    expect(await txHash(v.V4B_RAW)).toBe(expected.V4.b);
    expect(await txHash(v.V4B_NORMALIZED)).toBe(expected.V4.b);
  });

  it("V5: null quantity, blank note becomes null", async () => {
    expect(canonicalTransactionJson(v.V5_TX)).toBe(expected.V5.canonical);
    expect(await txHash(v.V5_TX)).toBe(expected.V5.hash);
  });

  it("V6: in/qris, out/transfer, prive/cash in one day", async () => {
    const { daily } = await monthly(v.V6_PERIOD, v.V6_ROWS);
    expect(daily[0]!.canon).toBe(expected.V6.dayCanon);
    expect(daily[0]!.hash).toBe(expected.V6.dailyHash);
  });

  it("V7: quote, backslash, newline and emoji", async () => {
    const canonical = canonicalTransactionJson(v.V7_TX);
    expect(canonical).toContain('"item":"Kaos \\"Logo\\" \\\\ 🎨 edisi terbatas"');
    expect(canonical).toBe(expected.V7.canonical);
    expect(await txHash(v.V7_TX)).toBe(expected.V7.hash);
  });

  it("V8: annual dataHash", async () => {
    const input = v.v8Input(expected.V3.dataHash);
    expect(annualCanonicalJson(input)).toBe(expected.V8.canonical);
    expect(await annualDataHash(input)).toBe(expected.V8.hash);
  });

  it("V9: bytes32 conversion", () => {
    expect(toBytes32(expected.V1.hash)).toBe(expected.V9.bytes32);
    expect(expected.V9.bytes32).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("V10: Postgres timestamptz(3) text forms give the same canonical string and hash", async () => {
    for (const text of v.V10_VARIANTS) {
      expect(canonicalTime(text)).toBe(expected.V10.canonical);
      expect(await txHash({ ...v.V1_TX, created_at: text })).toBe(expected.V10.hash);
    }
    for (const text of v.V10_ZERO_MS) expect(canonicalTime(text)).toBe(expected.V10.canonicalZeroMs);
    expect(expected.V10.hash).toBe(expected.V1.hash);
    expect(() => canonicalTime("2026-11-03 02:15:09.12")).toThrow();
    expect(() => canonicalTime("2026-11-03 02:15:09.1234+00")).toThrow();
  });

  // V10 against a real Postgres timestamptz(3) column: lib/supabase/db.integration.test.ts (npm run test:db).

  it("V11: partial period (UNTIL form) differs from the full form", async () => {
    const until = await monthly(v.V11_PERIOD, v.V11_ROWS, v.V11_COVERED_UNTIL);
    const full = await monthly(v.V11_PERIOD, v.V11_ROWS);
    expect(until.dataHash).toBe(expected.V11.untilDataHash);
    expect(full.dataHash).toBe(expected.V11.fullDataHash);
    expect(until.dataHash).not.toBe(full.dataHash);
  });

  it("V12: annual with covered_until differs from V8", async () => {
    const input = { ...v.v8Input(expected.V3.dataHash), coveredUntil: v.V12_COVERED_UNTIL };
    expect(annualCanonicalJson(input)).toBe(expected.V12.canonical);
    expect(await annualDataHash(input)).toBe(expected.V12.hash);
    expect(expected.V12.hash).not.toBe(expected.V8.hash);
  });

  it("V13: out with each category; the category changes the hash", async () => {
    expect(canonicalTransactionJson(v.V13_HPP)).toBe(expected.V13.hpp.canonical);
    expect(canonicalTransactionJson(v.V13_BIAYA_TETAP)).toBe(expected.V13.biaya_tetap.canonical);
    expect(canonicalTransactionJson(v.V13_BIAYA_LAIN)).toBe(expected.V13.biaya_lain.canonical);
    expect(expected.V13.hpp.canonical).toContain('"category":"hpp"');
    expect(await txHash(v.V13_HPP)).toBe(expected.V13.hpp.hash);
    expect(await txHash(v.V13_BIAYA_TETAP)).toBe(expected.V13.biaya_tetap.hash);
    expect(await txHash(v.V13_BIAYA_LAIN)).toBe(expected.V13.biaya_lain.hash);
    expect(new Set([expected.V13.hpp.hash, expected.V13.biaya_tetap.hash, expected.V13.biaya_lain.hash]).size).toBe(3);
  });

  it("V14: in and prive carry category null (11 keys)", async () => {
    for (const [tx, want] of [
      [v.V14_IN, expected.V14.in],
      [v.V14_PRIVE, expected.V14.prive],
    ] as const) {
      const canonical = canonicalTransactionJson(tx);
      expect(canonical).toBe(want.canonical);
      expect(canonical).toContain('"category":null');
      expect(Object.keys(JSON.parse(canonical) as object)).toHaveLength(11);
      expect(await txHash(tx)).toBe(want.hash);
    }
  });

  it.each(v.V15_REJECTED)("V15: rejects %s", (_name, tx) => {
    expect(() => canonicalTransaction(tx)).toThrow(HashInputError);
  });

  it("V15: rejects a transaction without the category key", () => {
    const { category: _drop, ...rest } = v.V13_HPP; // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(() => canonicalTransaction(rest as TransactionInput)).toThrow(HashInputError);
  });
});

describe("one-character changes that MUST change the hash (SPEC 11.1)", () => {
  const base = { ...v.V1_TX };
  const txCases: [string, Partial<TransactionInput>][] = [
    ["one letter of item", { item: "Es teH" }],
    ["one letter of note", { note: "a" }],
    ["amount + 1", { amount: 60001 }],
    ["quantity + 1", { quantity: 13 }],
    ["type in to prive", { type: "prive" }],
    ["channel qris to cash", { channel: "cash" }],
    ["source manual to sample", { source: "sample" }],
    ["created_at + 1 ms", { created_at: "2026-11-03T02:15:09.121Z" }],
    ["one hex char of id", { id: "0b6e3c1a-4d2f-4e8a-9c71-2f5d8a1b3c4f" }],
    ["corrects_id null to uuid", { corrects_id: "1a000000-0000-4000-8000-000000000001" }],
    ["type in to out (category follows)", { type: "out", category: "hpp" }],
  ];

  it.each(txCases)("transaction: %s", async (_name, patch) => {
    const changed = { ...base, ...patch } as TransactionInput;
    expect(canonicalTransaction(changed)).not.toEqual(canonicalTransaction(base));
    expect(await txHash(changed)).not.toBe(expected.V1.hash);
  });

  it.each<[string, TransactionInput]>([
    ["category hpp to biaya_tetap", v.V13_BIAYA_TETAP],
    ["category hpp to biaya_lain", v.V13_BIAYA_LAIN],
  ])("transaction: %s", async (_name, changed) => {
    expect(await txHash(changed)).not.toBe(expected.V13.hpp.hash);
  });

  it("monthly: category of the 27 Feb expense", async () => {
    const changed = v.V3_ROWS.map((r) => (r.type === "out" ? { ...r, category: "biaya_lain" } : r));
    expect((await monthly(v.V3_PERIOD, changed)).dataHash).not.toBe(expected.V3.dataHash);
  });

  const febRows = v.V3_ROWS;
  it("monthly: moving a transaction by one day", async () => {
    const moved = febRows.map((r, i) => (i === 0 ? { ...r, trx_date: "2026-02-03" } : r));
    expect((await monthly(v.V3_PERIOD, moved)).dataHash).not.toBe(expected.V3.dataHash);
  });

  it("monthly: one character of businessId", async () => {
    const other = "7d1f0c2e-8b3a-4c5d-9e6f-1a2b3c4d5e60";
    expect((await monthly(v.V3_PERIOD, febRows, null, other)).dataHash).not.toBe(expected.V3.dataHash);
  });

  it("monthly: period", async () => {
    const shifted = febRows.map((r) => ({ ...r, trx_date: r.trx_date.replace("2026-02", "2026-03") }));
    expect((await monthly("2026-03", shifted)).dataHash).not.toBe(expected.V3.dataHash);
  });

  it("monthly: covered_until moved by one day", async () => {
    const a = await monthly(v.V11_PERIOD, v.V11_ROWS, "2026-12-08");
    expect(a.dataHash).not.toBe(expected.V11.untilDataHash);
  });

  const annual = () => v.v8Input(expected.V3.dataHash);
  it.each<[string, () => ReturnType<typeof v.v8Input>]>([
    [
      "one character of a monthly data_hash",
      () => ({ ...annual(), months: annual().months.map((m, i) => (i === 0 ? { ...m, data_hash: `${"3".repeat(63)}4` } : m)) }),
    ],
    ["summary total_in + 1 (net_profit follows)", () => ({ ...annual(), summary: { ...annual().summary, total_in: 15000001, net_profit: 6000001 } })],
    ["summary total_prive + 1", () => ({ ...annual(), summary: { ...annual().summary, total_prive: 1000001 } })],
    ["summary transaction_count + 1", () => ({ ...annual(), summary: { ...annual().summary, transaction_count: 121 } })],
    ["year", () => ({ ...annual(), year: "2025", months: annual().months.map((m) => ({ ...m, period: m.period.replace("2026", "2025") })) })],
    ["covered_until null to a date", () => ({ ...annual(), coveredUntil: "2026-12-07" })],
  ])("annual: %s", async (_name, build) => {
    expect(await annualDataHash(build())).not.toBe(expected.V8.hash);
  });

  it("annual: covered_until moved by one day", async () => {
    const input = { ...annual(), coveredUntil: "2026-12-08" };
    expect(await annualDataHash(input)).not.toBe(expected.V12.hash);
  });
});

describe("changes that MUST NOT change the hash (SPEC 11.1)", () => {
  it("input key order of a transaction", async () => {
    const reordered = Object.fromEntries(Object.entries(v.V1_TX).reverse()) as unknown as TransactionInput;
    expect(await txHash(reordered)).toBe(expected.V1.hash);
  });

  it("input order of transactions, drafts, and derived or display fields", async () => {
    const noisy: LedgerRow[] = [
      ...[...v.V3_ROWS].reverse().map((r) => ({
        ...r,
        business_name: "Studio Contoh",
        opening_cash: 5_000_000,
        running_balance: 123,
        channel_label: "Tunai",
      })),
      { ...v.V3_ROWS[0]!, id: "2b000000-0000-4000-8000-0000000000ff", status: "draft" },
    ];
    expect((await monthly(v.V3_PERIOD, noisy)).dataHash).toBe(expected.V3.dataHash);
  });

  it("whitespace runs and Unicode form inside text", async () => {
    expect(await txHash({ ...v.V1_TX, item: "  Es  teh \n" })).toBe(expected.V1.hash);
  });

  it("time zone or text form of created_at", async () => {
    expect(await txHash({ ...v.V1_TX, created_at: new Date("2026-11-03T02:15:09.120Z") })).toBe(expected.V1.hash);
  });
});
