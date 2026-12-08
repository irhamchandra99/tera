/**
 * Cost analysis cards for the selected month (SPEC 16.6): revenue, HPP, gross profit, fixed
 * cost, other cost, net profit, and the BEP (always labelled "Estimasi"). Display only: every
 * number comes from props (lib/metrics/costs.ts via lib/client/dashboard.ts).
 */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { BreakEvenPosition } from "@/lib/metrics/charts";
import type { CostBreakdown } from "@/lib/metrics/costs";

export interface CostCardsProps {
  breakdown: CostBreakdown;
  position: BreakEvenPosition | null;
  isCurrentMonth: boolean;
}

export function CostCards({ breakdown: b, position, isCurrentMonth }: CostCardsProps) {
  const items = [
    ["cost-revenue", T.costs.revenue, b.revenue],
    ["cost-cogs", T.costs.cogs, b.cogs],
    ["cost-gross-profit", T.costs.grossProfit, b.grossProfit],
    ["cost-fixed", T.costs.fixedCost, b.fixedCost],
    ["cost-other", T.costs.otherCost, b.otherCost],
    ["cost-net-profit", T.costs.netProfit, b.netProfit],
  ] as const;

  return (
    <section className="cost-analysis" data-testid="cost-analysis">
      <h2>{T.costs.title}</h2>
      {b.incomplete && (
        <p className="cost-incomplete" role="alert" data-testid="cost-incomplete" data-count={b.uncategorizedCount}>
          {T.costs.incomplete(b.uncategorizedCount, formatRupiah(b.uncategorized))}
        </p>
      )}
      <div className="cards">
        {items.map(([testId, label, value]) => (
          <article key={testId} className="card" data-testid={testId}>
            <h3>{label}</h3>
            <p className={`value${value < 0 ? " negative" : ""}`}>
              {formatRupiah(value)}
              {isCurrentMonth && <small> ({T.dashboard.untilToday})</small>}
            </p>
          </article>
        ))}
        <article className="card card-bep" data-testid="cost-bep" data-reason={b.breakEvenReason ?? ""}>
          <h3>
            {T.costs.breakEven} <span className="badge-estimate" data-testid="cost-bep-estimate">{T.costs.estimate}</span>
          </h3>
          {b.breakEven !== null ? (
            <p className="value" data-testid="cost-bep-value">
              {formatRupiah(b.breakEven)} <small>{T.costs.perMonth}</small>
            </p>
          ) : (
            <p className="cost-bep-reason" data-testid="cost-bep-reason">
              {T.costs.reasons[b.breakEvenReason ?? ""] ?? ""}
            </p>
          )}
          {position && (
            <p className={position.status === "below" ? "growth-down" : "growth-up"} data-testid="cost-bep-position" data-status={position.status}>
              {position.status === "above"
                ? T.costs.above(formatRupiah(position.diff), position.label)
                : position.status === "below"
                  ? T.costs.below(formatRupiah(-position.diff), position.label)
                  : T.costs.equal}
            </p>
          )}
          <p className="note" data-testid="cost-bep-note">
            {T.costs.breakEvenNote}
          </p>
        </article>
      </div>
    </section>
  );
}
