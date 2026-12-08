"use client";
/** Dashboard glue: useDashboard + display components. */
import { useState } from "react";
import { AlertList } from "@/components/AlertList";
import { BreakEvenChart } from "@/components/BreakEvenChart";
import { CashBalanceChart } from "@/components/CashBalanceChart";
import { ChannelTable } from "@/components/ChannelTable";
import { CostCards } from "@/components/CostCards";
import { CostCompositionChart } from "@/components/CostCompositionChart";
import { GrowthCards } from "@/components/GrowthCards";
import { MonthPicker } from "@/components/MonthPicker";
import { MonthlyChart } from "@/components/MonthlyChart";
import { MonthlyTable } from "@/components/MonthlyTable";
import { MonthSummary } from "@/components/MonthSummary";
import { Notice } from "@/components/Notice";
import { useApp } from "@/lib/client/app-context";
import { currentPeriod, monthLabel, shiftPeriod } from "@/lib/client/format";
import { useDashboard } from "@/lib/client/use-dashboard";
import type { AlertConfig } from "@/lib/metrics/alerts";
import { T } from "@/lib/text";

export function DashboardClient({ config }: { config: AlertConfig }) {
  const { business } = useApp();
  const [period, setPeriod] = useState(() => currentPeriod());
  const d = useDashboard(business.id, business.openingCash, period, config);

  return (
    <div data-testid="dashboard">
      <h1>{T.dashboard.title}</h1>
      <MonthPicker
        period={period}
        label={monthLabel(period)}
        onChange={setPeriod}
        onPrevious={() => setPeriod((p) => shiftPeriod(p, -1))}
        onNext={() => setPeriod((p) => shiftPeriod(p, 1))}
      />
      {d.error && <Notice kind="error" message={d.error} testId="dashboard-error" />}
      {d.loading && <p data-testid="dashboard-loading">{T.common.loading}</p>}
      {d.data && (
        <>
          <AlertList cash={d.data.alerts.cash} spend={d.data.alerts.spend} />
          <MonthSummary summary={d.data.summary} />
          <GrowthCards
            growth={d.data.growth}
            values={{ totalIn: d.data.summary.totals.totalIn, totalOut: d.data.summary.totals.totalOut, netProfit: d.data.summary.totals.netProfit }}
            isCurrentMonth={d.data.isCurrentMonth}
          />
          <CostCards breakdown={d.data.costs.breakdown} position={d.data.costs.position} isCurrentMonth={d.data.isCurrentMonth} />
          <CostCompositionChart composition={d.data.costs.composition} monthLabel={monthLabel(period)} />
          {d.data.costs.chart && <BreakEvenChart chart={d.data.costs.chart} monthLabel={monthLabel(period)} />}
          <ChannelTable lines={d.data.channels} />
          <MonthlyChart series={d.data.series} labels={d.data.series.map((p) => monthLabel(p.period))} />
          <MonthlyTable series={d.data.series} labels={d.data.series.map((p) => monthLabel(p.period))} />
          <CashBalanceChart balances={d.data.cashBalances} labels={d.data.cashBalances.map((b) => monthLabel(b.period))} />
        </>
      )}
    </div>
  );
}
