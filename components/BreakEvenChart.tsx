/**
 * Break-even chart in plain SVG: revenue line (y = x), total cost line (fixed cost + variable
 * ratio x revenue), their meeting point (the BEP), and this month's revenue. Points come from
 * props (lib/metrics/charts.ts); this file only scales them. Shown only when the BEP exists.
 * Colors: .bep-revenue, .bep-cost, .bep-point, .bep-current in globals.css.
 */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { BreakEvenChart as ChartData } from "@/lib/metrics/charts";

export interface BreakEvenChartProps {
  chart: ChartData;
  monthLabel: string;
  width?: number;
  height?: number;
}

export function BreakEvenChart({ chart, monthLabel, width = 560, height = 300 }: BreakEvenChartProps) {
  const pad = { top: 16, right: 16, bottom: 36, left: 16 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const sx = (x: number) => pad.left + (x / chart.xMax) * plotW;
  const sy = (y: number) => pad.top + plotH - (y / chart.yMax) * plotH;
  const [r0, r1] = chart.revenueLine;
  const [c0, c1] = chart.costLine;
  const cur = chart.current;

  return (
    <figure className="bep-chart" data-testid="bep-chart">
      <figcaption>
        {T.costs.bepChartTitle} <span className="badge-estimate">{T.costs.estimate}</span>
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={T.costs.bepChartLabel(monthLabel)} width="100%">
        <line className="chart-axis" x1={sx(0)} x2={sx(chart.xMax)} y1={sy(0)} y2={sy(0)} />
        <line className="chart-axis" x1={sx(0)} x2={sx(0)} y1={sy(0)} y2={sy(chart.yMax)} />
        <line className="bep-revenue" x1={sx(r0.x)} y1={sy(r0.y)} x2={sx(r1.x)} y2={sy(r1.y)} data-testid="bep-line-revenue">
          <title>{T.costs.bepChartRevenue}</title>
        </line>
        <line className="bep-cost" x1={sx(c0.x)} y1={sy(c0.y)} x2={sx(c1.x)} y2={sy(c1.y)} data-testid="bep-line-cost">
          <title>{T.costs.bepChartCost}</title>
        </line>
        <line className="bep-current" x1={sx(cur.x)} x2={sx(cur.x)} y1={sy(0)} y2={sy(chart.yMax)} data-testid="bep-current">
          <title>{`${T.costs.bepChartCurrent}: ${formatRupiah(cur.x)}`}</title>
        </line>
        <circle className="bep-point" cx={sx(chart.breakEven.x)} cy={sy(chart.breakEven.y)} r={5} data-testid="bep-point">
          <title>{`${T.costs.bepChartPoint}: ${formatRupiah(chart.breakEven.x)}`}</title>
        </circle>
        <text className="chart-label" x={sx(0)} y={height - 18}>
          0
        </text>
        <text className="chart-label" x={sx(chart.xMax)} y={height - 18} textAnchor="end">
          {formatRupiah(chart.xMax)}
        </text>
        <text className="chart-label" x={sx(chart.breakEven.x)} y={height - 4} textAnchor="middle">
          {`BEP ${formatRupiah(chart.breakEven.x)}`}
        </text>
      </svg>
      <p className="chart-legend">
        <span className="legend-bep-revenue">— {T.costs.bepChartRevenue}</span> <span className="legend-bep-cost">— {T.costs.bepChartCost}</span>{" "}
        <span className="legend-bep-point">● {T.costs.bepChartPoint}</span> <span className="legend-bep-current">| {T.costs.bepChartCurrent}</span>
      </p>
      <table data-testid="bep-chart-table">
        <caption>{T.costs.bepChartTableTitle}</caption>
        <thead>
          <tr>
            <th>{T.costs.bepChartRow}</th>
            <th>{T.costs.bepChartAxis}</th>
            <th>{T.costs.bepChartCostAt}</th>
          </tr>
        </thead>
        <tbody>
          <tr data-testid="bep-row-start">
            <td>{T.costs.bepChartStart}</td>
            <td className="amount">{formatRupiah(c0.x)}</td>
            <td className="amount">{formatRupiah(c0.y)}</td>
          </tr>
          <tr data-testid="bep-row-current">
            <td>{T.costs.bepChartCurrent}</td>
            <td className="amount">{formatRupiah(cur.x)}</td>
            <td className="amount">{formatRupiah(cur.costY)}</td>
          </tr>
          <tr data-testid="bep-row-point">
            <td>{T.costs.bepChartPoint}</td>
            <td className="amount">{formatRupiah(chart.breakEven.x)}</td>
            <td className="amount">{formatRupiah(chart.breakEven.y)}</td>
          </tr>
          <tr data-testid="bep-row-end">
            <td>{T.costs.bepChartEnd}</td>
            <td className="amount">{formatRupiah(c1.x)}</td>
            <td className="amount">{formatRupiah(c1.y)}</td>
          </tr>
        </tbody>
      </table>
    </figure>
  );
}
