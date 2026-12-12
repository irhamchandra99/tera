/**
 * Expense composition per category for the selected month: one stacked bar, plus the same numbers
 * as a table (with a color key per row). Display only. Colors come from CSS classes (.bar-hpp,
 * .bar-biaya_tetap, .bar-biaya_lain, .bar-uncategorized) in globals.css.
 */
import { T } from "@/lib/text";
import { formatPermille, formatRupiah } from "@/lib/client/format";
import type { Composition, CompositionKey } from "@/lib/metrics/charts";

export interface CostCompositionChartProps {
  composition: Composition;
  monthLabel: string;
  /** Lebar maksimum batang (px). Bawaan: selebar kartu. */
  width?: number;
}

function label(key: CompositionKey): string {
  return key === "uncategorized" ? T.costs.uncategorized : (T.categoriesShort[key] ?? key);
}

export function CostCompositionChart({ composition, monthLabel, width }: CostCompositionChartProps) {
  return (
    <figure className="cost-composition" data-testid="cost-composition">
      <figcaption>
        <h2>{T.costs.compositionTitle}</h2>
      </figcaption>
      {composition.total === 0 ? (
        <p className="chart-empty" data-testid="cost-composition-empty">
          {T.costs.compositionEmpty}
        </p>
      ) : (
        <div className="composition-track" role="img" aria-label={T.costs.compositionLabel(monthLabel)} style={{ maxWidth: width }}>
          {composition.items.map((item) => (
            <div
              key={item.key}
              className={`bar-${item.key}`}
              hidden={item.amount === 0}
              style={{ flexGrow: item.amount / composition.total }}
              title={`${label(item.key)}: ${formatRupiah(item.amount)} (${item.permille === null ? "-" : formatPermille(item.permille)})`}
              data-testid="composition-bar"
              data-key={item.key}
            />
          ))}
        </div>
      )}
      <div className="table-scroll" tabIndex={0} role="region" aria-label={T.costs.compositionTitle}>
        <table data-testid="cost-composition-table">
          <thead>
            <tr>
              <th>{T.costs.category}</th>
              <th className="amount">{T.costs.amount}</th>
              <th className="amount">{T.costs.share}</th>
            </tr>
          </thead>
          <tbody>
            {composition.items.map((item) => (
              <tr key={item.key} data-testid="composition-row" data-key={item.key}>
                <td>
                  <span className={`swatch bar-${item.key}`} aria-hidden="true" />
                  {label(item.key)}
                </td>
                <td className="amount">{formatRupiah(item.amount)}</td>
                <td className="amount">{item.permille === null ? "-" : formatPermille(item.permille)}</td>
              </tr>
            ))}
            <tr className="total-row" data-testid="composition-total">
              <td>{T.costs.total}</td>
              <td className="amount">{formatRupiah(composition.total)}</td>
              <td className="amount">{composition.total > 0 ? "100,0%" : "-"}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </figure>
  );
}
