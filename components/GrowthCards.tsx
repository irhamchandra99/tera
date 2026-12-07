/** Month-over-month growth for income, expense, and net profit (SPEC 16.4). Display only. */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { Growth } from "@/lib/metrics/growth";

export interface GrowthCardsProps {
  growth: { totalIn: Growth; totalOut: Growth; netProfit: Growth };
  values: { totalIn: number; totalOut: number; netProfit: number };
  isCurrentMonth: boolean;
}

const ITEMS = [
  ["totalIn", T.dashboard.metricIn, "growth-in"],
  ["totalOut", T.dashboard.metricOut, "growth-out"],
  ["netProfit", T.dashboard.metricProfit, "growth-profit"],
] as const;

export function GrowthCards({ growth, values, isCurrentMonth }: GrowthCardsProps) {
  return (
    <section className="growth" data-testid="growth">
      <h2>{T.dashboard.growthTitle}</h2>
      <div className="cards">
        {ITEMS.map(([key, label, testId]) => {
          const g = growth[key];
          return (
            <article key={key} className="card" data-testid={testId} data-kind={g.kind}>
              <h3>{label}</h3>
              <p className="value">
                {formatRupiah(values[key])}
                {isCurrentMonth && <small> ({T.dashboard.untilToday})</small>}
              </p>
              {g.kind === "none" ? (
                <p className="growth-none">{T.dashboard.noComparison}</p>
              ) : (
                <p className={g.diff < 0 ? "growth-down" : "growth-up"}>
                  <span data-testid={`${testId}-percent`}>{g.label}</span> ({g.diff >= 0 ? "+" : ""}
                  {formatRupiah(g.diff)})
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
