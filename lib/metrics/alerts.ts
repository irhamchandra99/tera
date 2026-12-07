/**
 * Alerts (SPEC 16.5): cash running low and spending spike. Evaluated for today (Asia/Jakarta),
 * shown on the owner's dashboard only. Information, not financial advice; blocks nothing.
 */
import { cashBalance, type CashRow } from "./cash";
import { addDays, daysBetween } from "./dates";
import { growth } from "./growth";

export interface AlertConfig {
  cashLowDays: number;
  spendSpikePercent: number;
  spendSpikeMinRupiah: number;
}

export const DEFAULT_ALERT_CONFIG: AlertConfig = { cashLowDays: 7, spendSpikePercent: 150, spendSpikeMinRupiah: 100_000 };

function positiveInt(raw: string | undefined, fallback: number, allowZero = false): number {
  const text = (raw ?? "").trim();
  if (!/^[0-9]{1,13}$/.test(text)) return fallback;
  const n = Number(text);
  if (!Number.isSafeInteger(n) || (!allowZero && n === 0)) return fallback;
  return n;
}

/** ALERT_* from the environment; empty or invalid values fall back to the defaults. */
export function parseAlertConfig(env: Record<string, string | undefined>): AlertConfig {
  return {
    cashLowDays: positiveInt(env.ALERT_CASH_LOW_DAYS, DEFAULT_ALERT_CONFIG.cashLowDays),
    spendSpikePercent: positiveInt(env.ALERT_SPEND_SPIKE_PERCENT, DEFAULT_ALERT_CONFIG.spendSpikePercent),
    spendSpikeMinRupiah: positiveInt(env.ALERT_SPEND_SPIKE_MIN_RUPIAH, DEFAULT_ALERT_CONFIG.spendSpikeMinRupiah, true),
  };
}

export type CashAlert =
  | { kind: "ok"; balance: number; dailyOut: number }
  | { kind: "empty"; balance: number }
  | { kind: "low"; balance: number; dailyOut: number; days: number };

function sumOut(rows: readonly CashRow[], from: string, to: string, types: readonly string[]): number {
  let total = 0;
  for (const r of rows) {
    if (r.status === "confirmed" && types.includes(r.type) && r.trx_date >= from && r.trx_date <= to) total += r.amount;
  }
  return total;
}

/**
 * Kas menipis: rataKeluarHarian = floor((pengeluaran + prive in the last 30 days incl. today) / 30).
 * Alert when saldoKas(today) <= 0, or rataKeluarHarian > 0 and saldo < rataKeluarHarian x days.
 */
export function cashLowAlert(openingCash: number, rows: readonly CashRow[], today: string, config: AlertConfig): CashAlert {
  const balance = cashBalance(openingCash, rows, today);
  if (balance <= 0) return { kind: "empty", balance };
  const dailyOut = Math.floor(sumOut(rows, addDays(today, -29), today, ["out", "prive"]) / 30);
  if (dailyOut > 0 && balance < dailyOut * config.cashLowDays) {
    return { kind: "low", balance, dailyOut, days: Math.floor(balance / dailyOut) };
  }
  return { kind: "ok", balance, dailyOut };
}

export type SpendAlert =
  | { kind: "insufficient-data" }
  | { kind: "ok"; thisWeek: number; baseline: number }
  | { kind: "spike"; thisWeek: number; baseline: number; percentLabel: string };

/**
 * Pengeluaran melonjak: mingguIni = pengeluaran (out) in the last 7 days incl. today; dasar =
 * floor(pengeluaran in the 28 days before those 7 / 4). Needs the first confirmed transaction
 * at least 35 days before today. Prive is not an expense (BR-10) and does not count here.
 */
export function spendSpikeAlert(rows: readonly CashRow[], today: string, config: AlertConfig): SpendAlert {
  let first: string | null = null;
  for (const r of rows) if (r.status === "confirmed" && (first === null || r.trx_date < first)) first = r.trx_date;
  if (first === null || daysBetween(first, today) < 35) return { kind: "insufficient-data" };

  const weekStart = addDays(today, -6);
  const thisWeek = sumOut(rows, weekStart, today, ["out"]);
  const baseline = Math.floor(sumOut(rows, addDays(weekStart, -28), addDays(weekStart, -1), ["out"]) / 4);
  const spike =
    baseline > 0 &&
    thisWeek * 100 >= baseline * config.spendSpikePercent &&
    thisWeek - baseline >= config.spendSpikeMinRupiah;
  if (!spike) return { kind: "ok", thisWeek, baseline };
  // "naik Y%" uses the same integer rounding as SPEC 16.4.
  const g = growth(thisWeek, baseline, true);
  return { kind: "spike", thisWeek, baseline, percentLabel: g.kind === "value" ? g.label.replace(/^\+/, "") : "" };
}
