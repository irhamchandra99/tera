/** Month totals and cash balance (SPEC 16.1, 16.2). Display only. */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { MonthSummaryData } from "@/lib/client/summary";

export interface MonthSummaryProps {
  summary: MonthSummaryData;
}

export function MonthSummary({ summary }: MonthSummaryProps) {
  const { totals, cash, sample } = summary;
  const items: [string, string, number][] = [
    ["summary-in", T.summary.totalIn, totals.totalIn],
    ["summary-out", T.summary.totalOut, totals.totalOut],
    ["summary-prive", T.summary.totalPrive, totals.totalPrive],
    ["summary-profit", T.summary.netProfit, totals.netProfit],
    ["summary-cash-open", T.summary.openingCash, cash.opening],
    ["summary-cash-close", cash.closingIsToday ? T.summary.closingCashToday : T.summary.closingCash, cash.closing],
  ];
  return (
    <section className="month-summary" data-testid="month-summary">
      <div className="section-head">
        <h2>{T.summary.title}</h2>
        {sample && (
          <span className="sample-badge" data-testid="sample-badge">
            {T.common.sampleData}
          </span>
        )}
      </div>
      <dl>
        {items.map(([id, label, value]) => (
          <div key={id} className={id === "summary-cash-close" ? "summary-highlight" : undefined}>
            <dt>{label}</dt>
            <dd data-testid={id} className={value < 0 ? "negative" : undefined}>
              {formatRupiah(value)}
            </dd>
          </div>
        ))}
        <div>
          <dt>{T.summary.count}</dt>
          <dd data-testid="summary-count">{totals.transactionCount}</dd>
        </div>
      </dl>
      <p className="hint">{T.summary.priveNote}</p>
      {cash.closing < 0 && (
        <p className="hint negative" data-testid="summary-negative-cash">
          {T.summary.negativeCash}
        </p>
      )}
    </section>
  );
}
