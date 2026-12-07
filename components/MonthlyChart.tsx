/**
 * 12-month chart in plain SVG (no chart library): bars for income and expense, a line for net
 * profit. Colors come from CSS classes (.chart-in, .chart-out, .chart-profit) in globals.css.
 * Display only; MonthlyTable shows the same numbers as text.
 */
import { T } from "@/lib/text";
import type { MonthPoint } from "@/lib/metrics/series";

export interface MonthlyChartProps {
  series: MonthPoint[];
  labels: string[];
  width?: number;
  height?: number;
}

export function MonthlyChart({ series, labels, width = 720, height = 260 }: MonthlyChartProps) {
  const pad = { top: 16, right: 12, bottom: 28, left: 12 };
  const values = series.flatMap((p) => [p.totalIn, p.totalOut, p.netProfit, 0]);
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const plotH = height - pad.top - pad.bottom;
  const plotW = width - pad.left - pad.right;
  const y = (v: number) => pad.top + ((max - v) / (max - min)) * plotH;
  const slot = plotW / Math.max(series.length, 1);
  const barW = Math.max(2, slot * 0.3);
  const cx = (i: number) => pad.left + slot * i + slot / 2;
  const line = series.map((p, i) => `${cx(i)},${y(p.netProfit)}`).join(" ");
  const first = labels[0] ?? "";
  const last = labels[labels.length - 1] ?? "";

  return (
    <figure className="monthly-chart" data-testid="monthly-chart">
      <figcaption>{T.dashboard.chartTitle}</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={T.dashboard.chartLabel(first, last)} width="100%">
        <line className="chart-axis" x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} />
        {series.map((p, i) => (
          <g key={p.period} data-testid="chart-month" data-period={p.period}>
            <rect className="chart-in" x={cx(i) - barW} y={Math.min(y(p.totalIn), y(0))} width={barW} height={Math.abs(y(0) - y(p.totalIn))}>
              <title>{`${labels[i]} ${T.dashboard.metricIn}: ${p.totalIn}`}</title>
            </rect>
            <rect className="chart-out" x={cx(i)} y={Math.min(y(p.totalOut), y(0))} width={barW} height={Math.abs(y(0) - y(p.totalOut))}>
              <title>{`${labels[i]} ${T.dashboard.metricOut}: ${p.totalOut}`}</title>
            </rect>
            <text className="chart-label" x={cx(i)} y={height - 8} textAnchor="middle">
              {(labels[i] ?? "").slice(0, 3)}
            </text>
          </g>
        ))}
        <polyline className="chart-profit" points={line} fill="none" />
        {series.map((p, i) => (
          <circle key={p.period} className="chart-profit-dot" cx={cx(i)} cy={y(p.netProfit)} r={3}>
            <title>{`${labels[i]} ${T.dashboard.metricProfit}: ${p.netProfit}`}</title>
          </circle>
        ))}
      </svg>
      <p className="chart-legend">
        <span className="legend-in">■ {T.dashboard.metricIn}</span> <span className="legend-out">■ {T.dashboard.metricOut}</span>{" "}
        <span className="legend-profit">● {T.dashboard.metricProfit}</span>
      </p>
    </figure>
  );
}
