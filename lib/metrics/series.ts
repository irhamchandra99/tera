/**
 * Monthly series and channel summary (SPEC 16.1, 16.3). Display values only, never hashed.
 * Only confirmed transactions count.
 */
import { shiftMonth } from "./dates";
import { periodTotals, type PeriodTotals } from "./totals";

export interface MetricRow {
  trx_date: string;
  type: string;
  amount: number;
  status: string;
  channel: string;
}

export interface MonthPoint extends PeriodTotals {
  period: string;
}

/** `count` consecutive months ending at `endPeriod` (oldest first). Empty months are zeros. */
export function monthlySeries(rows: readonly MetricRow[], endPeriod: string, count = 12): MonthPoint[] {
  const byMonth = new Map<string, MetricRow[]>();
  for (const r of rows) {
    if (r.status !== "confirmed") continue;
    const key = r.trx_date.slice(0, 7);
    const list = byMonth.get(key) ?? [];
    list.push(r);
    byMonth.set(key, list);
  }
  const out: MonthPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const period = shiftMonth(endPeriod, -i);
    out.push({ period, ...periodTotals(byMonth.get(period) ?? []) });
  }
  return out;
}

export const CHANNEL_KEYS = ["cash", "qris", "transfer"] as const;

export interface ChannelLine {
  channel: (typeof CHANNEL_KEYS)[number];
  totalIn: number;
  totalOut: number;
  totalPrive: number;
  /** pemasukan - pengeluaran - prive */
  net: number;
}

/** Per channel for the given rows (SPEC 16.3). Every channel is present, zeros included. */
export function channelSummary(rows: readonly MetricRow[]): ChannelLine[] {
  return CHANNEL_KEYS.map((channel) => {
    const t = periodTotals(rows.filter((r) => r.channel === channel));
    return { channel, totalIn: t.totalIn, totalOut: t.totalOut, totalPrive: t.totalPrive, net: t.totalIn - t.totalOut - t.totalPrive };
  });
}
