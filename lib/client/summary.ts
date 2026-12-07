/**
 * Month summary for the transactions page (SPEC 16.1, 16.2). Pure function over rows that the
 * page already loaded; uses the shared formulas in lib/metrics.
 */
import { periodCash, type PeriodCash } from "@/lib/metrics/cash";
import { periodTotals, type PeriodTotals } from "@/lib/metrics/totals";
import { periodRange } from "./format";

export interface MonthSummaryData {
  totals: PeriodTotals;
  cash: PeriodCash;
  /** True when the month contains sample data (label "Data contoh", SPEC 17). */
  sample: boolean;
}

export function buildMonthSummary(
  monthRows: readonly { type: string; amount: number; status: string; source: string }[],
  cashRows: readonly { type: string; amount: number; status: string; trx_date: string }[],
  openingCash: number,
  period: string,
  today: string,
): MonthSummaryData {
  const [first, last] = periodRange(period);
  return {
    totals: periodTotals(monthRows),
    cash: periodCash(openingCash, cashRows, first, last, today),
    sample: monthRows.some((r) => r.source === "sample"),
  };
}
