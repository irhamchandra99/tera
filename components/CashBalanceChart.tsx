/**
 * Closing cash balance of each of the last 12 months, plain SVG line with dots, plus the same
 * numbers as a table. Values come from props (lib/metrics/charts.ts monthlyCashBalances). The
 * zero line is drawn so a negative balance is visible. Colors: .cash-line, .cash-dot in globals.css.
 */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { MonthCash } from "@/lib/metrics/charts";

export interface CashBalanceChartProps {
  balances: MonthCash[];
  labels: string[];
  width?: number;
  height?: number;
}

export function CashBalanceChart({ balances, labels, width = 720, height = 220 }: CashBalanceChartProps) {
  const pad = { top: 16, right: 12, bottom: 28, left: 12 };
  const values = balances.flatMap((b) => (b.closing === null ? [] : [b.closing]));
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const plotH = height - pad.top - pad.bottom;
  const plotW = width - pad.left - pad.right;
  const y = (v: number) => pad.top + ((max - v) / (max - min)) * plotH;
  const slot = plotW / Math.max(balances.length, 1);
  const cx = (i: number) => pad.left + slot * i + slot / 2;
  const points = balances
    .map((b, i) => (b.closing === null ? null : `${cx(i)},${y(b.closing)}`))
    .filter((p): p is string => p !== null)
    .join(" ");
  const first = labels[0] ?? "";
  const last = labels[labels.length - 1] ?? "";

  return (
    <figure className="cash-chart" data-testid="cash-chart">
      <figcaption>{T.cashChart.title}</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={T.cashChart.label(first, last)} width="100%">
        <line className="chart-axis" x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} />
        <polyline className="cash-line" points={points} fill="none" />
        {balances.map((b, i) => (
          <g key={b.period} data-testid="cash-chart-month" data-period={b.period}>
            {b.closing !== null && (
              <circle className={`cash-dot${b.closing < 0 ? " negative" : ""}`} cx={cx(i)} cy={y(b.closing)} r={3}>
                <title>{`${labels[i]} ${T.cashChart.closing}: ${formatRupiah(b.closing)}`}</title>
              </circle>
            )}
            <text className="chart-label" x={cx(i)} y={height - 8} textAnchor="middle">
              {(labels[i] ?? "").slice(0, 3)}
            </text>
          </g>
        ))}
      </svg>
      <p className="note">{T.cashChart.note}</p>
      <table data-testid="cash-table">
        <thead>
          <tr>
            <th>{T.cashChart.month}</th>
            <th>{T.cashChart.closing}</th>
          </tr>
        </thead>
        <tbody>
          {balances.map((b, i) => (
            <tr key={b.period} data-testid="cash-row" data-period={b.period}>
              <td>{labels[i]}</td>
              <td className={`amount${b.closing !== null && b.closing < 0 ? " negative" : ""}`}>
                {b.closing === null ? T.cashChart.future : formatRupiah(b.closing)}
                {b.untilToday && <small> ({T.cashChart.untilToday})</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
