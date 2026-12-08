/**
 * Dashboard data (SPEC 16) built from the business's confirmed transactions. Pure function:
 * the hook loads rows, this turns them into what the components display.
 */
import { cashLowAlert, spendSpikeAlert, type AlertConfig, type CashAlert, type SpendAlert } from "@/lib/metrics/alerts";
import {
  breakEvenChart,
  breakEvenPosition,
  costComposition,
  monthlyCashBalances,
  type BreakEvenChart,
  type BreakEvenPosition,
  type Composition,
  type MonthCash,
} from "@/lib/metrics/charts";
import { costBreakdown, type CostBreakdown } from "@/lib/metrics/costs";
import { growth, type Growth } from "@/lib/metrics/growth";
import { channelSummary, monthlySeries, type ChannelLine, type MonthPoint } from "@/lib/metrics/series";
import { shiftPeriod } from "./format";
import { buildMonthSummary, type MonthSummaryData } from "./summary";

export interface DashboardRow {
  trx_date: string;
  type: string;
  amount: number;
  status: string;
  channel: string;
  source: string;
  category?: string | null;
}

/** HPP, gross profit, and BEP for the selected month (SPEC 16.6). Always an estimate. */
export interface CostView {
  breakdown: CostBreakdown;
  position: BreakEvenPosition | null;
  composition: Composition;
  chart: BreakEvenChart | null;
}

export interface DashboardData {
  period: string;
  isCurrentMonth: boolean;
  summary: MonthSummaryData;
  growth: { totalIn: Growth; totalOut: Growth; netProfit: Growth };
  series: MonthPoint[];
  channels: ChannelLine[];
  alerts: { cash: CashAlert; spend: SpendAlert };
  costs: CostView;
  /** Closing cash balance of the 12 months ending at the selected month (SPEC 16.2). */
  cashBalances: MonthCash[];
}

export function buildDashboard(
  rows: readonly DashboardRow[],
  openingCash: number,
  period: string,
  today: string,
  config: AlertConfig,
): DashboardData {
  const confirmed = rows.filter((r) => r.status === "confirmed");
  const inMonth = (p: string) => confirmed.filter((r) => r.trx_date.startsWith(`${p}-`));
  const monthRows = inMonth(period);
  const prevPeriod = shiftPeriod(period, -1);
  const prevRows = inMonth(prevPeriod);
  const series = monthlySeries(confirmed, period, 12);
  const current = series[series.length - 1] as MonthPoint;
  const prev = monthlySeries(confirmed, prevPeriod, 1)[0] as MonthPoint;
  const hasPrev = prevRows.length > 0;
  const upToToday = confirmed.filter((r) => r.trx_date <= today);
  const breakdown = costBreakdown(monthRows);

  return {
    period,
    isCurrentMonth: today.startsWith(`${period}-`),
    summary: buildMonthSummary(monthRows, confirmed, openingCash, period, today),
    growth: {
      totalIn: growth(current.totalIn, prev.totalIn, hasPrev),
      totalOut: growth(current.totalOut, prev.totalOut, hasPrev),
      netProfit: growth(current.netProfit, prev.netProfit, hasPrev),
    },
    series,
    channels: channelSummary(monthRows),
    alerts: {
      cash: cashLowAlert(openingCash, upToToday, today, config),
      spend: spendSpikeAlert(upToToday, today, config),
    },
    costs: {
      breakdown,
      position: breakEvenPosition(breakdown),
      composition: costComposition(breakdown),
      chart: breakEvenChart(breakdown),
    },
    cashBalances: monthlyCashBalances(openingCash, confirmed, period, today, 12),
  };
}
