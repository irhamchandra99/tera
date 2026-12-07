/** Same numbers as MonthlyChart, as a table (accessible alternative). Display only. */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { MonthPoint } from "@/lib/metrics/series";

export function MonthlyTable({ series, labels }: { series: MonthPoint[]; labels: string[] }) {
  return (
    <section className="monthly-table" data-testid="monthly-table">
      <h2>{T.dashboard.tableTitle}</h2>
      <table>
        <thead>
          <tr>
            <th>{T.dashboard.month}</th>
            <th>{T.dashboard.metricIn}</th>
            <th>{T.dashboard.metricOut}</th>
            <th>{T.dashboard.metricProfit}</th>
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
    </section>
  );
}
