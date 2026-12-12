/**
 * Closing cash balance of each of the last 12 months: area + line in plain SVG, dots and labels in
 * HTML (so they keep their size when the chart stretches), plus the same numbers in a table. Values
 * come from props (lib/metrics/charts.ts monthlyCashBalances). The zero line is drawn only when a
 * balance is negative. Colors: .cash-area, .cash-line, .cash-dot in globals.css.
 */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { MonthCash } from "@/lib/metrics/charts";

export interface CashBalanceChartProps {
  balances: MonthCash[];
  labels: string[];
  /** Lebar koordinat SVG; grafik selalu selebar kartu. */
  width?: number;
  /** Tinggi area grafik (px). */
  height?: number;
}

export function CashBalanceChart({ balances, labels, width = 1200, height = 150 }: CashBalanceChartProps) {
  const pad = 10;
  const values = balances.flatMap((b) => (b.closing === null ? [] : [b.closing]));
  const max = Math.max(...values, 1) * 1.064; // sedikit ruang di atas titik tertinggi
  const min = Math.min(...values, 0);
  const y = (v: number) => Math.round(height - pad - ((v - min) / (max - min)) * (height - 2 * pad));
  const share = (i: number) => (i + 0.5) / Math.max(balances.length, 1);
  const base = min < 0 ? y(0) : height;
  const points = balances.flatMap((b, i) => (b.closing === null ? [] : [{ x: share(i) * width, y: y(b.closing) }]));
  const line = points.map((p) => `${p.x},${p.y}`).join(" ");
  const start = points[0];
  const end = points[points.length - 1];
  const area = start && end ? `${start.x},${base} ${line} ${end.x},${base}` : "";
  const first = labels[0] ?? "";
  const last = labels[labels.length - 1] ?? "";

  return (
    <figure className="cash-chart" data-testid="cash-chart">
      <figcaption>
        <h2>{T.cashChart.title}</h2>
      </figcaption>
      <div className="chart-plot" role="img" aria-label={T.cashChart.label(first, last)} style={{ height }}>
        {min < 0 && <div className="chart-zero" style={{ top: y(0) }} />}
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <polygon className="cash-area" points={area} />
          <polyline className="cash-line" points={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {balances.map((b, i) => (
          <div key={b.period} data-testid="cash-chart-month" data-period={b.period}>
            {b.closing !== null && (
              <span
                className={`cash-dot${b.closing < 0 ? " negative" : ""}`}
                style={{ left: `${share(i) * 100}%`, top: y(b.closing) }}
                title={`${labels[i]} ${T.cashChart.closing}: ${formatRupiah(b.closing)}`}
              />
            )}
          </div>
        ))}
      </div>
      <div className="chart-months" aria-hidden="true">
        {balances.map((b, i) => (
          <span key={b.period}>{(labels[i] ?? "").slice(0, 3)}</span>
        ))}
      </div>
      <p className="note">{T.cashChart.note}</p>
      <details>
        <summary>{T.cashChart.tableTitle}</summary>
        <div className="table-scroll" tabIndex={0} role="region" aria-label={T.cashChart.tableTitle}>
          <table data-testid="cash-table">
            <thead className="sr-only">
              <tr>
                <th>{T.cashChart.month}</th>
                <th>{T.cashChart.closing}</th>
              </tr>
            </thead>
            <tbody>
              {balances.map((b, i) => (
                <tr key={b.period} data-testid="cash-row" data-period={b.period}>
                  <td>
                    {labels[i]}
                    {b.untilToday && ` (${T.cashChart.untilToday})`}
                  </td>
                  <td className={`amount${b.closing !== null && b.closing < 0 ? " negative" : ""}`}>
                    {b.closing === null ? T.cashChart.future : formatRupiah(b.closing)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
