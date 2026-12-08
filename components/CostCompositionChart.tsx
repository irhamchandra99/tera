/**
 * Expense composition per category for the selected month: horizontal bars in plain SVG with
 * amount and percent, plus the same numbers as a table. Display only. Bar colors come from CSS
 * classes (.bar-hpp, .bar-biaya_tetap, .bar-biaya_lain, .bar-uncategorized) in globals.css.
 */
import { T } from "@/lib/text";
import { formatPermille, formatRupiah } from "@/lib/client/format";
import type { Composition, CompositionKey } from "@/lib/metrics/charts";

export interface CostCompositionChartProps {
  composition: Composition;
  monthLabel: string;
  width?: number;
}

function label(key: CompositionKey): string {
  return key === "uncategorized" ? T.costs.uncategorized : (T.categoriesShort[key] ?? key);
}

export function CostCompositionChart({ composition, monthLabel, width = 560 }: CostCompositionChartProps) {
  const rowH = 30;
  const labelW = 130;
  const valueW = 170;
  const barMax = width - labelW - valueW;
  const height = composition.items.length * rowH + 8;
  const max = Math.max(...composition.items.map((i) => i.amount), 1);

  return (
    <figure className="cost-composition" data-testid="cost-composition">
      <figcaption>{T.costs.compositionTitle}</figcaption>
      {composition.total === 0 ? (
        <p data-testid="cost-composition-empty">{T.costs.compositionEmpty}</p>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={T.costs.compositionLabel(monthLabel)} width="100%">
          {composition.items.map((item, i) => {
            const y = 4 + i * rowH;
            const w = Math.round((item.amount / max) * barMax);
            const share = item.permille === null ? "-" : formatPermille(item.permille);
            return (
              <g key={item.key} data-testid="composition-bar" data-key={item.key}>
                <text className="chart-label" x={0} y={y + rowH / 2 + 4}>
                  {label(item.key)}
                </text>
                <rect className={`bar-${item.key}`} x={labelW} y={y + 4} width={w} height={rowH - 10}>
                  <title>{`${label(item.key)}: ${formatRupiah(item.amount)} (${share})`}</title>
                </rect>
                <text className="chart-label" x={labelW + w + 6} y={y + rowH / 2 + 4}>
                  {`${formatRupiah(item.amount)} (${share})`}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      <table data-testid="cost-composition-table">
        <thead>
          <tr>
            <th>{T.costs.category}</th>
            <th>{T.costs.amount}</th>
            <th>{T.costs.share}</th>
          </tr>
        </thead>
        <tbody>
          {composition.items.map((item) => (
            <tr key={item.key} data-testid="composition-row" data-key={item.key}>
              <td>{label(item.key)}</td>
              <td className="amount">{formatRupiah(item.amount)}</td>
              <td className="amount">{item.permille === null ? "-" : formatPermille(item.permille)}</td>
            </tr>
          ))}
          <tr data-testid="composition-total">
            <td>{T.costs.total}</td>
            <td className="amount">{formatRupiah(composition.total)}</td>
            <td className="amount">{composition.total > 0 ? "100,0%" : "-"}</td>
          </tr>
        </tbody>
      </table>
    </figure>
  );
}
