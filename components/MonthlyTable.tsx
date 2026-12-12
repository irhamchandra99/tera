/** Same numbers as MonthlyChart, as a collapsible table (accessible alternative). Display only. */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { MonthPoint } from "@/lib/metrics/series";

export function MonthlyTable({ series, labels }: { series: MonthPoint[]; labels: string[] }) {
  return (
    <details className="monthly-table" data-testid="monthly-table">
      <summary>{T.dashboard.tableTitle}</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={T.dashboard.tableTitle}>
        <table>
          <thead>
            <tr>
              <th>{T.dashboard.month}</th>
              <th className="amount">{T.dashboard.metricIn}</th>
              <th className="amount">{T.dashboard.metricOut}</th>
              <th className="amount">{T.dashboard.metricProfit}</th>
            </tr>
          </thead>
          <tbody>
            {series.map((p, i) => (
              <tr key={p.period} data-testid="monthly-row" data-period={p.period}>
                <td>{labels[i]}</td>
                <td className="amount">{formatRupiah(p.totalIn)}</td>
                <td className="amount">{formatRupiah(p.totalOut)}</td>
                <td className={`amount${p.netProfit < 0 ? " negative" : ""}`}>{formatRupiah(p.netProfit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
