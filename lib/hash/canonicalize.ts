/**
 * Canonical data for Tera hashes (SPEC 3.0, 3.1). Rules version 4.0, frozen on 8 Dec 2026
 * (adds `category`; version 3.0 of 7 Dec 2026 is not supported any more, SPEC 13).
 * Any change here changes every hash and breaks verification of sealed reports.
 */

export class HashInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HashInputError";
  }
}

export type CanonicalValue =
  | null
  | boolean
  | number
  | string
  | CanonicalValue[]
  | { [key: string]: CanonicalValue };

export const TRANSACTION_TYPES = ["in", "out", "prive"] as const;
export const CHANNELS = ["cash", "qris", "transfer"] as const;
export const SOURCES = ["manual", "voice", "sample"] as const;
/** Expense categories (SPEC 3.0, version 4.0). Required for type 'out', null otherwise. */
export const CATEGORIES = ["hpp", "biaya_tetap", "biaya_lain"] as const;
export const MAX_AMOUNT = 1_000_000_000_000;

export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export type Channel = (typeof CHANNELS)[number];
export type Source = (typeof SOURCES)[number];
export type Category = (typeof CATEGORIES)[number];

/** The eleven hashed fields of one transaction, as read from the database (SPEC 3.0). */
export interface TransactionInput {
  id: string;
  type: string;
  item: string;
  quantity: number | null;
  amount: number;
  channel: string;
  /** 'hpp' | 'biaya_tetap' | 'biaya_lain' for type 'out'; null for 'in' and 'prive'. */
  category: string | null;
  corrects_id: string | null;
  note: string | null;
  source: string;
  created_at: string | Date;
}

/** One transaction in canonical form. Key order here is irrelevant; canonicalJson sorts keys. */
export interface CanonicalTransaction {
  amount: number;
  category: Category | null;
  channel: Channel;
  corrects_id: string | null;
  created_at: string;
  id: string;
  item: string;
  note: string | null;
  quantity: number | null;
  source: Source;
  type: TransactionType;
}

const TRANSACTION_KEYS: readonly (keyof TransactionInput)[] = [
  "amount",
  "category",
  "channel",
  "corrects_id",
  "created_at",
  "id",
  "item",
  "note",
  "quantity",
  "source",
  "type",
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const YEAR = /^\d{4}$/;
const TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|z|[+-]\d{2}(?::?\d{2})?)$/;

function assertWellFormed(text: string, field: string): void {
  if (!text.isWellFormed()) {
    throw new HashInputError(`${field}: teks bukan Unicode yang valid (ada surrogate tunggal).`);
  }
}

/**
 * Text normalisation (SPEC 3.0): NFC, every whitespace run to one U+0020, trim.
 * Idempotent: normalizeText(normalizeText(x)) === normalizeText(x).
 */
export function normalizeText(text: string): string {
  if (typeof text !== "string") throw new HashInputError("Teks harus berupa string.");
  assertWellFormed(text, "teks");
  return text.normalize("NFC").replace(/\s+/gu, " ").trim();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Canonical JSON (SPEC 3.0): keys sorted by UTF-16 code unit, no whitespace,
 * JSON.stringify string escaping, safe integers only.
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "boolean":
      return value ? "true" : "false";
    case "number":
      if (!Number.isSafeInteger(value) || Object.is(value, -0)) {
        throw new HashInputError(`Angka ${String(value)} bukan bilangan bulat aman.`);
      }
      return String(value);
    case "string":
      assertWellFormed(value, "string");
      return JSON.stringify(value);
    case "object": {
      if (Array.isArray(value)) {
        return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
      }
      if (!isPlainObject(value)) {
        throw new HashInputError("Hanya objek biasa yang bisa dikanonkan.");
      }
      const keys = Object.keys(value).sort();
      const parts = keys.map((key) => {
        assertWellFormed(key, "kunci");
        const item = value[key];
        if (item === undefined) throw new HashInputError(`Kunci "${key}" bernilai undefined.`);
        return `${JSON.stringify(key)}:${canonicalJson(item)}`;
      });
      return `{${parts.join(",")}}`;
    }
    default:
      throw new HashInputError(`Tipe ${typeof value} tidak bisa dikanonkan.`);
  }
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Validates a calendar date `YYYY-MM-DD` and returns it unchanged. */
export function canonicalDate(value: string, field = "tanggal"): string {
  const m = typeof value === "string" ? DATE.exec(value) : null;
  if (!m) throw new HashInputError(`${field} harus berformat YYYY-MM-DD.`);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1970 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new HashInputError(`${field} bukan tanggal yang valid.`);
  }
  return value;
}

/** Validates a period `YYYY-MM` and returns it unchanged. */
export function canonicalPeriod(value: string): string {
  if (typeof value !== "string" || !PERIOD.test(value)) {
    throw new HashInputError("Periode harus berformat YYYY-MM.");
  }
  return value;
}

/** Validates a year `YYYY` and returns it unchanged. */
export function canonicalYear(value: string): string {
  if (typeof value !== "string" || !YEAR.test(value) || Number(value) < 1970) {
    throw new HashInputError("Tahun harus berformat YYYY.");
  }
  return value;
}

/** Validates a UUID; accepts upper case and returns it in lower case. */
export function canonicalUuid(value: string, field = "id"): string {
  const lower = typeof value === "string" ? value.toLowerCase() : "";
  if (!UUID.test(lower)) throw new HashInputError(`${field} bukan UUID yang valid.`);
  return lower;
}

/** Last day of a period, as `YYYY-MM-DD`. */
export function lastDayOfPeriod(period: string): string {
  canonicalPeriod(period);
  const [y, m] = period.split("-").map(Number) as [number, number];
  return `${period}-${String(daysInMonth(y, m)).padStart(2, "0")}`;
}

/**
 * Canonical timestamp (SPEC 3.0, aturan created_at): the string is always built by code,
 * never copied from database text. Output: UTC, `YYYY-MM-DDTHH:mm:ss.sssZ`.
 * Rejects input without a time zone and input with more than 3 fractional digits.
 */
export function canonicalTime(value: string | Date): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new HashInputError("Waktu tidak valid.");
    return checkedIso(value.getTime());
  }
  const m = typeof value === "string" ? TIMESTAMP.exec(value) : null;
  if (!m) {
    throw new HashInputError(
      "Waktu harus ISO 8601 dengan zona waktu (Z atau +HH:MM), misalnya 2026-11-03T02:15:09.120Z.",
    );
  }
  const [, ys, mos, ds, hs, mis, ss, frac = "", zone] = m as unknown as string[];
  if (frac.length > 3) {
    throw new HashInputError("Waktu memiliki lebih dari 3 digit pecahan detik.");
  }
  const year = Number(ys);
  const month = Number(mos);
  const day = Number(ds);
  const hour = Number(hs);
  const minute = Number(mis);
  const second = Number(ss);
  const ms = Number(frac.padEnd(3, "0"));
  if (
    year < 1970 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month) ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    throw new HashInputError("Waktu memiliki komponen tanggal atau jam yang tidak valid.");
  }
  let offsetMinutes = 0;
  if (zone !== "Z" && zone !== "z") {
    const z = zone as string;
    const sign = z.startsWith("-") ? -1 : 1;
    const digits = z.slice(1).replace(":", "");
    const oh = Number(digits.slice(0, 2));
    const om = digits.length > 2 ? Number(digits.slice(2, 4)) : 0;
    if (oh > 14 || om > 59) throw new HashInputError("Zona waktu tidak valid.");
    offsetMinutes = sign * (oh * 60 + om);
  }
  const epoch = Date.UTC(year, month - 1, day, hour, minute, second, ms) - offsetMinutes * 60_000;
  return checkedIso(epoch);
}

function checkedIso(epoch: number): string {
  const iso = new Date(epoch).toISOString();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(iso) || iso < "1970") {
    throw new HashInputError("Waktu di luar rentang yang didukung.");
  }
  return iso;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new HashInputError(`${field} harus salah satu dari: ${allowed.join(", ")}.`);
  }
  return value as T;
}

/**
 * Category rule (SPEC 3.0, version 4.0): type 'out' needs one of CATEGORIES; 'in' and
 * 'prive' must have null. Any other combination is rejected, never guessed.
 */
function canonicalCategory(type: TransactionType, value: unknown): Category | null {
  if (type === "out") {
    if (value === null || value === undefined) {
      throw new HashInputError("category wajib diisi untuk transaksi out.");
    }
    return oneOf(value, CATEGORIES, "category");
  }
  if (value !== null) throw new HashInputError(`category harus null untuk transaksi ${type}.`);
  return null;
}

/**
 * Builds the canonical transaction (SPEC 3.0). The input must have exactly the eleven
 * hashed keys: a missing or extra key is rejected.
 */
export function canonicalTransaction(input: TransactionInput): CanonicalTransaction {
  if (!isPlainObject(input)) throw new HashInputError("Transaksi harus berupa objek.");
  const keys = Object.keys(input).sort();
  const expected = [...TRANSACTION_KEYS].sort();
  if (keys.length !== expected.length || keys.some((k, i) => k !== expected[i])) {
    throw new HashInputError(`Kunci transaksi harus tepat: ${expected.join(", ")}.`);
  }

  const { amount, quantity } = input;
  if (!Number.isSafeInteger(amount) || Object.is(amount, -0) || amount < 0 || amount > MAX_AMOUNT) {
    throw new HashInputError(`amount harus bilangan bulat 0 sampai ${MAX_AMOUNT}.`);
  }
  if (quantity !== null && (!Number.isSafeInteger(quantity) || quantity < 1)) {
    throw new HashInputError("quantity harus bilangan bulat >= 1 atau null.");
  }

  const item = normalizeText(input.item);
  if (item === "") throw new HashInputError("item tidak boleh kosong.");

  let note: string | null = null;
  if (input.note !== null) {
    if (typeof input.note !== "string") throw new HashInputError("note harus string atau null.");
    note = normalizeText(input.note) || null;
  }

  const type = oneOf(input.type, TRANSACTION_TYPES, "type");

  return {
    amount,
    category: canonicalCategory(type, input.category),
    channel: oneOf(input.channel, CHANNELS, "channel"),
    corrects_id: input.corrects_id === null ? null : canonicalUuid(input.corrects_id, "corrects_id"),
    created_at: canonicalTime(input.created_at),
    id: canonicalUuid(input.id, "id"),
    item,
    note,
    quantity,
    source: oneOf(input.source, SOURCES, "source"),
    type,
  };
}

/** Canonical JSON string of one transaction. */
export function canonicalTransactionJson(input: TransactionInput): string {
  return canonicalJson(canonicalTransaction(input));
}

/** Sort order inside one day (SPEC 3.0): created_at ascending, then id ascending. */
export function compareCanonicalTransactions(a: CanonicalTransaction, b: CanonicalTransaction): number {
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

/** Canonical day (SPEC 3.0): `{"d":"YYYY-MM-DD","t":[...]}`, transactions sorted. */
export function dayCanon(date: string, transactions: CanonicalTransaction[]): string {
  canonicalDate(date, "d");
  const sorted = [...transactions].sort(compareCanonicalTransactions);
  return canonicalJson({ d: date, t: sorted as unknown as CanonicalValue[] });
}
