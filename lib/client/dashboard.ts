/**
 * Dashboard data (SPEC 16) built from the business's confirmed transactions. Pure function:
 * the hook loads rows, this turns them into what the components display.
 */
import { cashLowAlert, spendSpikeAlert, type AlertConfig, type CashAlert, type SpendAlert } from "@/lib/metrics/alerts";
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
}

export interface DashboardData {
  period: string;
  isCurrentMonth: boolean;
  summary: MonthSummaryData;
  growth: { totalIn: Growth; totalOut: Growth; netProfit: Growth };
  series: MonthPoint[];
  channels: ChannelLine[];
  alerts: { cash: CashAlert; spend: SpendAlert };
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
  };
}
