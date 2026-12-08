/**
 * Pure helpers for the frontend: rupiah formatting and parsing, month navigation, grouping.
 * No React, no network. Dates use Asia/Jakarta (SPEC 16).
 */
import { MONTH_NAMES_ID, PERIOD_REGEX, jakartaDate, lastDayOf } from "@/lib/seal/rules";

export const MAX_AMOUNT = 1_000_000_000_000;

/** 60000 -> "Rp60.000", -1500 -> "-Rp1.500". */
export function formatRupiah(value: number): string {
  const sign = value < 0 ? "-" : "";
  const digits = Math.abs(Math.trunc(value)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}Rp${digits}`;
}

/** Per mille (1000 = 100%) to an Indonesian percent with one decimal: 605 -> "60,5%". */
export function formatPermille(permille: number): string {
  const sign = permille < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(permille));
  return `${sign}${Math.floor(abs / 10)},${abs % 10}%`;
}

/**
 * Parses a rupiah amount typed by a user. Accepts "60000", "60.000", "Rp 60.000", "60 000".
 * Rejects decimals ("60.000,50", "1.5"), negatives, and anything above 1 trillion.
 * Returns null when invalid.
 */
export function parseRupiah(input: string): number | null {
  const raw = input.trim().replace(/^rp\.?\s*/i, "");
  if (raw === "") return null;
  // Dots or spaces may only group thousands: 1.000.000 or 1 000 000.
  if (!/^\d{1,3}([. ]\d{3})*$|^\d+$/.test(raw)) return null;
  const n = Number(raw.replace(/[. ]/g, ""));
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX_AMOUNT) return null;
  return n;
}

/** "2026-01" -> "Januari 2026". */
export function monthLabel(period: string): string {
  const [y, m] = period.split("-");
  return `${MONTH_NAMES_ID[Number(m) - 1]} ${y}`;
}

/** "2026-01-05" -> "5 Jan 2026". */
export function shortDate(date: string): string {
  const [y, m, d] = date.split("-");
  return `${Number(d)} ${(MONTH_NAMES_ID[Number(m) - 1] ?? "").slice(0, 3)} ${y}`;
}

export function currentPeriod(now: Date = new Date()): string {
  return jakartaDate(now).slice(0, 7);
}

export function todayJakarta(now: Date = new Date()): string {
  return jakartaDate(now);
}

/** Moves a YYYY-MM period by `delta` months. */
export function shiftPeriod(period: string, delta: number): string {
  if (!PERIOD_REGEX.test(period)) throw new Error("Periode tidak valid.");
  const [y, m] = period.split("-").map(Number) as [number, number];
  const index = y * 12 + (m - 1) + delta;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

/** First and last date of a period: ["2026-02-01", "2026-02-28"]. */
export function periodRange(period: string): [string, string] {
  return [`${period}-01`, lastDayOf(period)];
}

/** Period (YYYY-MM) of a date (YYYY-MM-DD). */
export function periodOf(date: string): string {
  return date.slice(0, 7);
}

/** Groups rows by the period of their trx_date, newest period first. */
export function groupByPeriod<T extends { trx_date: string }>(rows: readonly T[]): { period: string; rows: T[] }[] {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const key = periodOf(row.trx_date);
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([period, list]) => ({ period, rows: list }));
}

/** Sepolia Etherscan link for a transaction hash, or null when the hash is not well formed. */
export function etherscanTxUrl(txHash: string | null): string | null {
  if (!txHash || !/^0x[0-9a-f]{64}$/i.test(txHash)) return null;
  return `https://sepolia.etherscan.io/tx/${txHash}`;
}

/** "0x1234...abcd" for display. */
export function shortHash(hash: string | null): string {
  if (!hash) return "-";
  return hash.length > 14 ? `${hash.slice(0, 8)}...${hash.slice(-6)}` : hash;
}
