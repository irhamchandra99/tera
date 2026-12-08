/**
 * Seal eligibility rules: BR-09 (monthly) and BR-11 (annual). Dates use Asia/Jakarta.
 * Pure functions; the caller supplies "now" and the data.
 */

export const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export const PERIOD_REGEX = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
export const YEAR_REGEX = /^[0-9]{4}$/;

const JAKARTA_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Asia/Jakarta as YYYY-MM-DD. */
export function jakartaDate(now: Date): string {
  return JAKARTA_DATE.format(now);
}

export function lastDayOf(period: string): string {
  const [y, m] = period.split("-").map(Number) as [number, number];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${period}-${String(days).padStart(2, "0")}`;
}

export function periodLabel(period: string): string {
  const [y, m] = period.split("-");
  return `${MONTH_NAMES_ID[Number(m) - 1]} ${y}`;
}

/** "7 Desember 2026" */
export function dateLabel(date: string): string {
  const [y, m, d] = date.split("-");
  return `${Number(d)} ${MONTH_NAMES_ID[Number(m) - 1]} ${y}`;
}

/** "Maret", "Maret dan Juli", "Maret, Juli, dan Agustus" */
export function joinIndonesian(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} dan ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, dan ${items[items.length - 1]}`;
}

export type Window =
  | { ok: true; coveredUntil: string | null }
  | { ok: false; code: "PERIOD_NOT_ENDED" | "ANNUAL_NOT_READY"; message: string };

/**
 * BR-09: a month may be sealed once it has ended or today is its last day.
 * With allowCurrent, the running month may be sealed up to today (covered_until, SPEC 3.3).
 */
export function monthlyWindow(period: string, now: Date, allowCurrent: boolean): Window {
  const today = jakartaDate(now);
  const current = today.slice(0, 7);
  if (period < current) return { ok: true, coveredUntil: null };
  if (period > current) {
    return { ok: false, code: "PERIOD_NOT_ENDED", message: `Periode ${periodLabel(period)} belum dimulai.` };
  }
  if (today === lastDayOf(period)) return { ok: true, coveredUntil: null };
  if (allowCurrent) return { ok: true, coveredUntil: today };
  return {
    ok: false,
    code: "PERIOD_NOT_ENDED",
    message: `Periode ${periodLabel(period)} belum berakhir. Laporan bisa disegel mulai ${dateLabel(lastDayOf(period))}.`,
  };
}

/** BR-11 (a): the year has ended, or allowCurrent (covered_until = today unless today is 31 Dec). */
export function annualWindow(year: string, now: Date, allowCurrent: boolean): Window {
  const today = jakartaDate(now);
  const currentYear = today.slice(0, 4);
  if (year < currentYear) return { ok: true, coveredUntil: null };
  if (year > currentYear) {
    return { ok: false, code: "ANNUAL_NOT_READY", message: `Tahun ${year} belum dimulai.` };
  }
  if (!allowCurrent) {
    return { ok: false, code: "ANNUAL_NOT_READY", message: `Tahun ${year} belum berakhir.` };
  }
  return { ok: true, coveredUntil: today === `${year}-12-31` ? null : today };
}

export type Readiness = { ok: true } | { ok: false; message: string; missing: string[] };

/**
 * BR-11 (b) and (c): every month with a confirmed transaction has a sealed monthly report
 * (pending does not count), and at least one monthly report is sealed.
 */
export function annualReadiness(
  year: string,
  monthsWithTransactions: Iterable<string>,
  sealedMonths: Iterable<string>,
): Readiness {
  const sealed = new Set(sealedMonths);
  const missing = [...new Set(monthsWithTransactions)].filter((p) => !sealed.has(p)).sort();
  if (missing.length > 0) {
    const names = missing.map((p) => MONTH_NAMES_ID[Number(p.slice(5, 7)) - 1] as string);
    return {
      ok: false,
      missing,
      message: `Bulan ${joinIndonesian(names)} ${year} belum disegel. Segel dulu laporan bulanannya.`,
    };
  }
  if (sealed.size === 0) {
    return {
      ok: false,
      missing: [],
      message: `Belum ada laporan bulanan tersegel pada tahun ${year}. Segel dulu laporan bulanannya.`,
    };
  }
  return { ok: true };
}

/** Minimal row shape for the category check: only type and category matter. */
export interface CategoryRow {
  type: string;
  category?: string | null;
  trx_date: string;
  item: string;
}

/**
 * Expense category rule (SPEC 3.0 version 4.0, migration 0009): every 'out' row needs a
 * category before its period can be sealed. Returns a friendly message listing the first
 * few rows, or null when every expense has a category. Rows written before migration 0009
 * may still have none; they are never hashed with a guess.
 */
export function uncategorizedExpenses(period: string, rows: readonly CategoryRow[]): { count: number; message: string } | null {
  const missing = rows
    .filter((r) => r.type === "out" && (r.category === null || r.category === undefined))
    .sort((a, b) => (a.trx_date < b.trx_date ? -1 : a.trx_date > b.trx_date ? 1 : 0));
  if (missing.length === 0) return null;
  const shown = missing.slice(0, 3).map((r) => `"${r.item}" (${dateLabel(r.trx_date)})`);
  const more = missing.length > shown.length ? `, dan ${missing.length - shown.length} lainnya` : "";
  return {
    count: missing.length,
    message:
      `Ada ${missing.length} pengeluaran pada ${periodLabel(period)} yang belum punya kategori: ${shown.join(", ")}${more}. ` +
      "Buka halaman Transaksi, ubah pengeluaran itu, dan pilih kategorinya (HPP, biaya tetap, atau biaya lain) sebelum menyegel.",
  };
}
