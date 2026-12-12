/**
 * 12-month chart without a chart library: bars for income and expense (HTML), a line for net profit
 * (SVG) with dots. Colors come from CSS classes (.chart-in, .chart-out, .chart-profit,
 * .chart-profit-dot) in globals.css. Display only; `children` holds MonthlyTable, the same numbers
 * as text.
 */
import type { ReactNode } from "react";
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { MonthPoint } from "@/lib/metrics/series";

export interface MonthlyChartProps {
  series: MonthPoint[];
  labels: string[];
  /** Lebar koordinat SVG; grafik selalu selebar kartu. */
  width?: number;
  /** Tinggi area grafik (px). */
  height?: number;
  /** Tabel angka, di bawah grafik pada kartu yang sama. */
  children?: ReactNode;
}

const DOT = 7; // ruang untuk titik laba di tepi atas/bawah

export function MonthlyChart({ series, labels, width = 1200, height = 240, children }: MonthlyChartProps) {
  const values = series.flatMap((p) => [p.totalIn, p.totalOut, p.netProfit]);
  const top = Math.max(...values, 1) * 1.03;
  const min = Math.min(...values, 0);
  // Garis nol: di dasar bila semua laba >= 0; kalau ada rugi, sisakan 17,5% tinggi di bawahnya,
  // atau lebih bila ruginya besar.
  let zero = min < 0 ? height * 0.825 : height - DOT;
  if ((-min / top) * zero > height - DOT - zero) zero = ((height - DOT) * top) / (top - min);
  const y = (v: number) => Math.round(zero - (v / top) * zero);
  const share = (i: number) => (i + 0.5) / Math.max(series.length, 1);
  const line = series.map((p, i) => `${share(i) * width},${y(p.netProfit)}`).join(" ");
  const first = labels[0] ?? "";
  const last = labels[labels.length - 1] ?? "";

  return (
    <figure className="monthly-chart" data-testid="monthly-chart">
      <figcaption className="section-head">
        <h2>{T.dashboard.chartTitle}</h2>
        <div className="chart-legend">
          <span>
            <i className="legend-in" aria-hidden="true" />
            {T.dashboard.metricIn}
          </span>
          <span>
            <i className="legend-out" aria-hidden="true" />
            {T.dashboard.metricOut}
          </span>
          <span>
            <i className="legend-profit" aria-hidden="true" />
            {T.dashboard.metricProfit}
          </span>
        </div>
      </figcaption>
      <div className="chart-plot" role="img" aria-label={T.dashboard.chartLabel(first, last)} style={{ height }}>
        <div className="chart-zero" style={{ top: zero }} />
        <div className="chart-bars" style={{ height: zero }}>
          {series.map((p, i) => (
            <div key={p.period} data-testid="chart-month" data-period={p.period}>
              <span
                className="chart-in"
                style={{ height: zero - y(p.totalIn) }}
                title={`${labels[i]} ${T.dashboard.metricIn}: ${formatRupiah(p.totalIn)}`}
              />
              <span
                className="chart-out"
                style={{ height: zero - y(p.totalOut) }}
                title={`${labels[i]} ${T.dashboard.metricOut}: ${formatRupiah(p.totalOut)}`}
              />
            </div>
          ))}
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <polyline className="chart-profit" points={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {series.map((p, i) => (
          <span
            key={p.period}
            className={`chart-profit-dot${p.netProfit < 0 ? " negative" : ""}`}
            style={{ left: `${share(i) * 100}%`, top: y(p.netProfit) }}
            title={`${labels[i]} ${T.dashboard.metricProfit}: ${formatRupiah(p.netProfit)}`}
          />
        ))}
      </div>
      <div className="chart-months" aria-hidden="true">
        {series.map((p, i) => (
          <span key={p.period}>{(labels[i] ?? "").slice(0, 3)}</span>
        ))}
      </div>
      {children}
    </figure>
  );
}
