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

/** Warna mengikuti arti, bukan arah: pengeluaran yang turun itu baik (hijau). */
function tone(key: (typeof ITEMS)[number][0], diff: number): string {
  if (diff === 0) return "growth-none";
  return (key === "totalOut" ? diff < 0 : diff > 0) ? "growth-good" : "growth-bad";
}

export function GrowthCards({ growth, values, isCurrentMonth }: GrowthCardsProps) {
  return (
    <section className="growth" data-testid="growth">
      <h2>{T.dashboard.growthTitle}</h2>
      <div className="growth-list">
        {ITEMS.map(([key, label, testId]) => {
          const g = growth[key];
          return (
            <article key={key} className="growth-item" data-testid={testId} data-kind={g.kind}>
              <div>
                <h3>{label}</h3>
                <p className="growth-value">
                  {formatRupiah(values[key])}
                  {isCurrentMonth && <small> {T.dashboard.untilToday}</small>}
                </p>
              </div>
              {g.kind === "none" ? (
                <p className="growth-change growth-none">{T.dashboard.noComparison}</p>
              ) : (
                <p className={`growth-change ${tone(key, g.diff)}`}>
                  <span data-testid={`${testId}-percent`}>{g.label}</span>
                  <span className="growth-diff">
                    {g.diff >= 0 ? "+" : ""}
                    {formatRupiah(g.diff)}
                  </span>
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
