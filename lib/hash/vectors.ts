/**
 * Fixed inputs for the golden vectors V1-V15 (SPEC 11.1), hash rules version 4.0.
 * Expected outputs live in vectors.json and are frozen (re-frozen 8 Dec 2026 when
 * `category` joined the canonical transaction). Never edit an input here without
 * approval: the frozen hashes in SPEC 11.1 depend on these exact values.
 */
import type { AnnualInput, LedgerRow } from "./chain";
import type { TransactionInput } from "./canonicalize";

export const BUSINESS_ID = "7d1f0c2e-8b3a-4c5d-9e6f-1a2b3c4d5e6f";

/** V1: the example transaction from SPEC 3.0. */
export const V1_TX: TransactionInput = {
  id: "0b6e3c1a-4d2f-4e8a-9c71-2f5d8a1b3c4e",
  type: "in",
  item: "Es teh",
  quantity: 12,
  amount: 60000,
  channel: "qris",
  category: null,
  corrects_id: null,
  note: null,
  source: "manual",
  created_at: "2026-11-03T02:15:09.120Z",
};

export const V1_CANONICAL =
  '{"amount":60000,"category":null,"channel":"qris","corrects_id":null,"created_at":"2026-11-03T02:15:09.120Z","id":"0b6e3c1a-4d2f-4e8a-9c71-2f5d8a1b3c4e","item":"Es teh","note":null,"quantity":12,"source":"manual","type":"in"}';

function row(trx_date: string, tx: TransactionInput): LedgerRow {
  return { ...tx, trx_date, status: "confirmed" };
}

/** V2: one day, three transactions given in random order; two share created_at. */
export const V2_PERIOD = "2026-11";
export const V2_DATE = "2026-11-01";
export const V2_ROWS: LedgerRow[] = [
  row(V2_DATE, {
    id: "1a000000-0000-4000-8000-000000000002",
    type: "in",
    item: "Roti bakar",
    quantity: 3,
    amount: 45000,
    channel: "qris",
    category: null,
    corrects_id: null,
    note: null,
    source: "manual",
    created_at: "2026-11-01T02:30:00.500Z",
  }),
  row(V2_DATE, {
    id: "1a000000-0000-4000-8000-000000000003",
    type: "in",
    item: "Kopi susu",
    quantity: 2,
    amount: 36000,
    channel: "cash",
    category: null,
    corrects_id: null,
    note: null,
    source: "manual",
    created_at: "2026-11-01T01:00:00.000Z",
  }),
  row(V2_DATE, {
    id: "1a000000-0000-4000-8000-000000000001",
    type: "out",
    item: "Gula aren 1 kg",
    quantity: 1,
    amount: 28000,
    channel: "transfer",
    category: "hpp",
    corrects_id: null,
    note: null,
    source: "manual",
    created_at: "2026-11-01T02:30:00.500Z",
  }),
];
/** Expected order: created_at ascending, then id ascending. */
export const V2_EXPECTED_ORDER = [
  "1a000000-0000-4000-8000-000000000003",
  "1a000000-0000-4000-8000-000000000001",
  "1a000000-0000-4000-8000-000000000002",
];

/** V3: period 2026-02 (28 days), transactions only on the 2nd and the 27th. */
export const V3_PERIOD = "2026-02";
export const V3_ROWS: LedgerRow[] = [
  row("2026-02-02", {
    id: "2b000000-0000-4000-8000-000000000001",
    type: "in",
    item: "Kaos sablon custom",
    quantity: 5,
    amount: 375000,
    channel: "transfer",
    category: null,
    corrects_id: null,
    note: null,
    source: "manual",
    created_at: "2026-02-02T03:00:00.000Z",
  }),
  row("2026-02-27", {
    id: "2b000000-0000-4000-8000-000000000002",
    type: "out",
    item: "Tinta sablon",
    quantity: null,
    amount: 150000,
    channel: "cash",
    category: "hpp",
    corrects_id: null,
    note: "Toko langganan",
    source: "manual",
    created_at: "2026-02-27T08:45:12.345Z",
  }),
];

/** V4: text normalisation. Each raw item must equal its normalised twin. */
const V4_BASE: TransactionInput = {
  id: "4d000000-0000-4000-8000-000000000001",
  type: "in",
  item: "",
  quantity: 1,
  amount: 22000,
  channel: "cash",
  category: null,
  corrects_id: null,
  note: null,
  source: "manual",
  created_at: "2026-11-05T04:00:00.000Z",
};
export const V4A_RAW: TransactionInput = { ...V4_BASE, item: "  Kopi   Susu Gula Aren " };
export const V4A_NORMALIZED: TransactionInput = { ...V4_BASE, item: "Kopi Susu Gula Aren" };
export const V4B_RAW: TransactionInput = { ...V4_BASE, item: "Café" };
export const V4B_NORMALIZED: TransactionInput = { ...V4_BASE, item: "Café" };

/** V5: null quantity, blank note (becomes null), null corrects_id. */
export const V5_TX: TransactionInput = {
  id: "5e000000-0000-4000-8000-000000000001",
  type: "out",
  item: "Listrik token",
  quantity: null,
  amount: 100000,
  channel: "transfer",
  category: "biaya_lain",
  corrects_id: null,
  note: "   ",
  source: "manual",
  created_at: "2026-11-06T05:00:00.000Z",
};

/** V6: one day with in/qris, out/transfer, prive/cash. */
export const V6_PERIOD = "2026-11";
export const V6_ROWS: LedgerRow[] = [
  row("2026-11-01", {
    id: "6f000000-0000-4000-8000-000000000001",
    type: "in",
    item: "Jasa desain logo",
    quantity: 1,
    amount: 750000,
    channel: "qris",
    category: null,
    corrects_id: null,
    note: null,
    source: "manual",
    created_at: "2026-11-01T02:00:00.000Z",
  }),
  row("2026-11-01", {
    id: "6f000000-0000-4000-8000-000000000002",
    type: "out",
    item: "Langganan aplikasi desain",
    quantity: 1,
    amount: 250000,
    channel: "transfer",
    category: "biaya_tetap",
    corrects_id: null,
    note: null,
    source: "manual",
    created_at: "2026-11-01T03:00:00.000Z",
  }),
  row("2026-11-01", {
    id: "6f000000-0000-4000-8000-000000000003",
    type: "prive",
    item: "Ambil untuk belanja rumah",
    quantity: null,
    amount: 200000,
    channel: "cash",
    category: null,
    corrects_id: null,
    note: null,
    source: "manual",
    created_at: "2026-11-01T04:00:00.000Z",
  }),
];

/** V7: quote, backslash, newline (normalised to a space) and emoji. */
export const V7_TX: TransactionInput = {
  id: "7a000000-0000-4000-8000-000000000001",
  type: "in",
  item: 'Kaos "Logo" \\ \u{1F3A8}\nedisi terbatas',
  quantity: 2,
  amount: 300000,
  channel: "cash",
  category: null,
  corrects_id: null,
  note: null,
  source: "manual",
  created_at: "2026-11-07T06:00:00.000Z",
};

/** V8: annual, three months; 2026-02 uses the V3 dataHash (filled in at test time). */
export function v8Input(v3DataHash: string): AnnualInput {
  return {
    businessId: BUSINESS_ID,
    year: "2026",
    months: [
      { period: "2026-03", data_hash: "3".repeat(64) },
      { period: "2026-01", data_hash: "1".repeat(64) },
      { period: "2026-02", data_hash: v3DataHash },
    ],
    summary: {
      net_profit: 6000000,
      total_in: 15000000,
      total_out: 9000000,
      total_prive: 1000000,
      transaction_count: 120,
    },
    coveredUntil: null,
  };
}

/** V10: the same instant as V1.created_at in the text forms Postgres/PostgREST can return. */
export const V10_VARIANTS = [
  "2026-11-03 02:15:09.12+00",
  "2026-11-03T02:15:09.120+00:00",
  "2026-11-03T09:15:09.12+07:00",
  "2026-11-03T02:15:09.12Z",
];
export const V10_ZERO_MS = ["2026-11-03 02:15:09+00", "2026-11-03T09:15:09+07:00", "2026-11-03T02:15:09.000Z"];

/** V11: period 2026-12 sealed early, covered until 2026-12-07. */
export const V11_PERIOD = "2026-12";
export const V11_COVERED_UNTIL = "2026-12-07";
export const V11_ROWS: LedgerRow[] = [
  row("2026-12-03", {
    id: "b1000000-0000-4000-8000-000000000001",
    type: "in",
    item: "Totebag lukis",
    quantity: 4,
    amount: 340000,
    channel: "qris",
    category: null,
    corrects_id: null,
    note: null,
    source: "sample",
    created_at: "2026-12-03T07:00:00.000Z",
  }),
  row("2026-12-07", {
    id: "b1000000-0000-4000-8000-000000000002",
    type: "out",
    item: "Kain kanvas",
    quantity: 10,
    amount: 200000,
    channel: "cash",
    category: "hpp",
    corrects_id: null,
    note: null,
    source: "sample",
    created_at: "2026-12-07T01:30:00.000Z",
  }),
];

/** V12: V8 sealed early, covered until 2026-12-07. */
export const V12_COVERED_UNTIL = "2026-12-07";

/** V13: one 'out' transaction per category; only `category` differs between them. */
const V13_BASE: TransactionInput = {
  id: "c1000000-0000-4000-8000-000000000001",
  type: "out",
  item: "Belanja usaha",
  quantity: null,
  amount: 125000,
  channel: "cash",
  category: "hpp",
  corrects_id: null,
  note: null,
  source: "manual",
  created_at: "2026-11-08T03:00:00.000Z",
};
export const V13_HPP: TransactionInput = { ...V13_BASE, category: "hpp" };
export const V13_BIAYA_TETAP: TransactionInput = { ...V13_BASE, category: "biaya_tetap" };
export const V13_BIAYA_LAIN: TransactionInput = { ...V13_BASE, category: "biaya_lain" };

/** V14: 'in' and 'prive' carry `"category":null` explicitly. */
export const V14_IN: TransactionInput = { ...V13_BASE, id: "c1000000-0000-4000-8000-000000000002", type: "in", category: null };
export const V14_PRIVE: TransactionInput = { ...V13_BASE, id: "c1000000-0000-4000-8000-000000000003", type: "prive", category: null };

/** V15: combinations that canonicalTransaction must reject (HashInputError). */
export const V15_REJECTED: [string, TransactionInput][] = [
  ["out tanpa kategori (null)", { ...V13_BASE, category: null }],
  ["out dengan kategori tidak dikenal", { ...V13_BASE, category: "bahan" }],
  ["out dengan kategori huruf besar", { ...V13_BASE, category: "HPP" }],
  ["out dengan kategori string kosong", { ...V13_BASE, category: "" }],
  ["in dengan kategori", { ...V14_IN, category: "hpp" }],
  ["prive dengan kategori", { ...V14_PRIVE, category: "biaya_lain" }],
];
