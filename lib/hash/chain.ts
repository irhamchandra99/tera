/**
 * Daily hash chain, monthly dataHash and annual dataHash (SPEC 3.2, 3.3, 3.8).
 */
import {
  HashInputError,
  type CanonicalTransaction,
  type TransactionInput,
  canonicalDate,
  canonicalJson,
  canonicalPeriod,
  canonicalTransaction,
  canonicalUuid,
  canonicalYear,
  dayCanon,
  lastDayOfPeriod,
} from "./canonicalize";
import { isHash, sha256Hex } from "./sha256";

/** A transaction row as read from the database. Extra columns are allowed and ignored. */
export interface LedgerRow extends TransactionInput {
  trx_date: string;
  status: string;
  [extra: string]: unknown;
}

export interface DailyHash {
  date: string;
  /** Genesis string for day 1, otherwise the previous day's hash. */
  prev: string;
  canon: string;
  hash: string;
}

export interface MonthlyInput {
  businessId: string;
  period: string;
  transactions: readonly LedgerRow[];
  /** `YYYY-MM-DD` when sealed before the last day of the period (SPEC 3.3), else null. */
  coveredUntil: string | null;
}

export interface MonthlyResult {
  dataHash: string;
  daily: DailyHash[];
}

export interface AnnualSummary {
  net_profit: number;
  total_in: number;
  total_out: number;
  total_prive: number;
  transaction_count: number;
}

export interface AnnualInput {
  businessId: string;
  year: string;
  months: readonly { period: string; data_hash: string }[];
  summary: AnnualSummary;
  /** `YYYY-MM-DD` when sealed before the year ends (SPEC 3.8), else null. */
  coveredUntil: string | null;
}

/** Genesis value for the first day of a period (SPEC 3.2). */
export function genesis(businessId: string, period: string): string {
  return `GENESIS|${canonicalUuid(businessId, "businessId")}|${canonicalPeriod(period)}`;
}

function pickTransaction(row: LedgerRow): TransactionInput {
  return {
    id: row.id,
    type: row.type,
    item: row.item,
    quantity: row.quantity,
    amount: row.amount,
    channel: row.channel,
    category: row.category,
    corrects_id: row.corrects_id,
    note: row.note,
    source: row.source,
    created_at: row.created_at,
  };
}

/** Last day covered by the chain: the period's last day, or coveredUntil (SPEC 3.3). */
function chainEnd(period: string, coveredUntil: string | null): string {
  const last = lastDayOfPeriod(period);
  if (coveredUntil === null) return last;
  canonicalDate(coveredUntil, "coveredUntil");
  if (!coveredUntil.startsWith(`${period}-`)) {
    throw new HashInputError("coveredUntil harus berada di dalam periode.");
  }
  if (coveredUntil >= last) {
    throw new HashInputError("coveredUntil hanya untuk periode yang belum berakhir; periode penuh memakai null.");
  }
  return coveredUntil;
}

/** Daily hash chain for one period (SPEC 3.2). Only `confirmed` rows count. */
export async function dailyChain(input: MonthlyInput): Promise<DailyHash[]> {
  const businessId = canonicalUuid(input.businessId, "businessId");
  const period = canonicalPeriod(input.period);
  const end = chainEnd(period, input.coveredUntil);

  const byDate = new Map<string, CanonicalTransaction[]>();
  const seen = new Set<string>();
  for (const row of input.transactions) {
    if (row.status === "draft") continue;
    if (row.status !== "confirmed") throw new HashInputError("status harus draft atau confirmed.");
    const date = canonicalDate(row.trx_date, "trx_date");
    if (!date.startsWith(`${period}-`)) {
      throw new HashInputError(`trx_date ${date} berada di luar periode ${period}.`);
    }
    if (date > end) {
      throw new HashInputError(`trx_date ${date} melewati tanggal cakupan ${end}.`);
    }
    const tx = canonicalTransaction(pickTransaction(row));
    if (seen.has(tx.id)) throw new HashInputError(`Transaksi ${tx.id} muncul dua kali.`);
    seen.add(tx.id);
    const list = byDate.get(date) ?? [];
    list.push(tx);
    byDate.set(date, list);
  }

  const lastDay = Number(end.slice(8, 10));
  const result: DailyHash[] = [];
  let prev = genesis(businessId, period);
  for (let day = 1; day <= lastDay; day++) {
    const date = `${period}-${String(day).padStart(2, "0")}`;
    const canon = dayCanon(date, byDate.get(date) ?? []);
    const hash = await sha256Hex(`${prev}|${canon}`);
    result.push({ date, prev, canon, hash });
    prev = hash;
  }
  return result;
}

/**
 * Monthly dataHash (SPEC 3.3):
 * full period:   sha256(businessId|period|h1|...|hN)
 * partial (U):   sha256(businessId|period|h1|...|hU|UNTIL|U)
 */
export async function monthlyDataHash(input: MonthlyInput): Promise<MonthlyResult> {
  const daily = await dailyChain(input);
  const businessId = canonicalUuid(input.businessId, "businessId");
  const parts = [businessId, input.period, ...daily.map((d) => d.hash)];
  if (input.coveredUntil !== null) parts.push("UNTIL", input.coveredUntil);
  return { dataHash: await sha256Hex(parts.join("|")), daily };
}

function safeInt(value: unknown, field: string, min: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || Object.is(value, -0) || value < min) {
    throw new HashInputError(`${field} harus bilangan bulat aman >= ${min}.`);
  }
  return value;
}

/** Canonical JSON string hashed for an annual report (SPEC 3.8). */
export function annualCanonicalJson(input: AnnualInput): string {
  const businessId = canonicalUuid(input.businessId, "businessId");
  const year = canonicalYear(input.year);

  let coveredUntil: string | null = null;
  if (input.coveredUntil !== null) {
    coveredUntil = canonicalDate(input.coveredUntil, "coveredUntil");
    if (!coveredUntil.startsWith(`${year}-`)) {
      throw new HashInputError("coveredUntil harus berada di dalam tahun laporan.");
    }
    if (coveredUntil >= `${year}-12-31`) {
      throw new HashInputError("coveredUntil hanya untuk tahun yang belum berakhir; tahun penuh memakai null.");
    }
  }

  if (input.months.length === 0) {
    throw new HashInputError("Laporan tahunan butuh minimal satu laporan bulanan tersegel.");
  }
  const seen = new Set<string>();
  const months = input.months.map(({ period, data_hash }) => {
    canonicalPeriod(period);
    if (!period.startsWith(`${year}-`)) {
      throw new HashInputError(`Periode ${period} berada di luar tahun ${year}.`);
    }
    if (coveredUntil !== null && period > coveredUntil.slice(0, 7)) {
      throw new HashInputError(`Periode ${period} melewati tanggal cakupan ${coveredUntil}.`);
    }
    if (seen.has(period)) throw new HashInputError(`Periode ${period} muncul dua kali.`);
    seen.add(period);
    if (!isHash(data_hash)) throw new HashInputError(`data_hash ${period} tidak valid.`);
    return { data_hash, period };
  });
  months.sort((a, b) => (a.period < b.period ? -1 : 1));

  const s = input.summary;
  const total_in = safeInt(s.total_in, "total_in", 0);
  const total_out = safeInt(s.total_out, "total_out", 0);
  const total_prive = safeInt(s.total_prive, "total_prive", 0);
  const transaction_count = safeInt(s.transaction_count, "transaction_count", 0);
  const net_profit = safeInt(s.net_profit, "net_profit", Number.MIN_SAFE_INTEGER);
  if (net_profit !== total_in - total_out) {
    throw new HashInputError("net_profit harus sama dengan total_in - total_out.");
  }

  return canonicalJson({
    business_id: businessId,
    covered_until: coveredUntil,
    months,
    summary: { net_profit, total_in, total_out, total_prive, transaction_count },
    year,
  });
}

/** Annual dataHash (SPEC 3.8). */
export async function annualDataHash(input: AnnualInput): Promise<string> {
  return sha256Hex(annualCanonicalJson(input));
}
