/**
 * Break-even chart in plain SVG: revenue line (y = x), total cost line (fixed cost + variable
 * ratio x revenue), their meeting point (the BEP), and this month's revenue. Points come from
 * props (lib/metrics/charts.ts); this file only scales them. Shown only when the BEP exists.
 * Colors: .bep-revenue, .bep-cost, .bep-point, .bep-current, .bep-profit in globals.css.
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

export function BreakEvenChart({ chart, monthLabel, width = 1000, height = 320 }: BreakEvenChartProps) {
  const pad = { top: 20, right: 40, bottom: 40, left: 40 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const sx = (x: number) => pad.left + (x / chart.xMax) * plotW;
  const sy = (y: number) => pad.top + plotH - (y / chart.yMax) * plotH;
  const [r0, r1] = chart.revenueLine;
  const [c0, c1] = chart.costLine;
  const bep = chart.breakEven;
  const cur = chart.current;
  const labelY = height - 14;

  // Teks omzet di sisi garis yang lega supaya tidak menimpa garis omzet atau terpotong.
  const currentOnRight = sx(cur.x) > width / 2;
  // "daerah untung" di tengah bidang hijau dekat ujung kanan; dilewati bila bidangnya sempit.
  const at = 0.92;
  const profitTop = sy(r0.y + (r1.y - r0.y) * at);
  const profitBottom = sy(c0.y + (c1.y - c0.y) * at);

  // Urut dari omzet terkecil, jadi BEP di atas "Omzet bulan ini" saat omzet melewati BEP.
  const rows = [
    { id: "bep-row-point", label: T.costs.bepChartPoint, x: bep.x, cost: bep.y },
    { id: "bep-row-current", label: T.costs.bepChartCurrent, x: cur.x, cost: cur.costY },
  ].sort((a, b) => a.x - b.x);

  return (
    <figure className="bep-chart" data-testid="bep-chart">
      <figcaption>
        {T.costs.bepChartTitle} <span className="badge-estimate">{T.costs.estimate}</span>
      </figcaption>
      {/* Di ponsel grafik digulir ke samping supaya tulisannya tetap terbaca. */}
      <div className="bep-scroll" tabIndex={0} role="region" aria-label={T.costs.bepChartTitle}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={T.costs.bepChartLabel(monthLabel)} width="100%">
          <line className="chart-axis" x1={sx(0)} x2={sx(chart.xMax)} y1={sy(0)} y2={sy(0)} />
          <line className="chart-axis" x1={sx(0)} x2={sx(0)} y1={sy(0)} y2={sy(chart.yMax)} />
          <polygon className="bep-profit" points={`${sx(bep.x)},${sy(bep.y)} ${sx(r1.x)},${sy(r1.y)} ${sx(c1.x)},${sy(c1.y)}`} />
          <line className="bep-revenue" x1={sx(r0.x)} y1={sy(r0.y)} x2={sx(r1.x)} y2={sy(r1.y)} data-testid="bep-line-revenue">
            <title>{T.costs.bepChartRevenue}</title>
          </line>
          <line className="bep-cost" x1={sx(c0.x)} y1={sy(c0.y)} x2={sx(c1.x)} y2={sy(c1.y)} data-testid="bep-line-cost">
            <title>{T.costs.bepChartCost}</title>
          </line>
          <line className="bep-current" x1={sx(cur.x)} x2={sx(cur.x)} y1={sy(0)} y2={sy(chart.yMax)} data-testid="bep-current">
            <title>{`${T.costs.bepChartCurrent}: ${formatRupiah(cur.x)}`}</title>
          </line>
          <text className="bep-text" x={sx(cur.x) + (currentOnRight ? -8 : 8)} y={36} textAnchor={currentOnRight ? "end" : "start"}>
            {`${T.costs.bepChartCurrent} ${formatRupiah(cur.x)}`}
          </text>
          <circle className="bep-point" cx={sx(bep.x)} cy={sy(bep.y)} r={9} data-testid="bep-point">
            <title>{`${T.costs.bepChartPoint}: ${formatRupiah(bep.x)}`}</title>
          </circle>
          <text className="bep-text bep-text-small" x={sx(0)} y={labelY}>
            0
          </text>
          <text className="bep-text bep-text-point" x={Math.max(sx(bep.x), pad.left + 100)} y={labelY} textAnchor="middle">
            {`BEP ${formatRupiah(bep.x)}`}
          </text>
          <text className="bep-text bep-text-small" x={sx(chart.xMax)} y={labelY} textAnchor="end">
            {formatRupiah(chart.xMax)}
          </text>
          {profitBottom - profitTop > 46 && (
            <text className="bep-text bep-text-profit" x={sx(chart.xMax * at)} y={(profitTop + profitBottom) / 2 + 5} textAnchor="middle">
              {T.costs.bepChartProfit}
            </text>
          )}
        </svg>
      </div>
      <div className="chart-legend">
        <span>
          <i className="legend-bep-revenue" aria-hidden="true" />
          {T.costs.bepChartRevenue}
        </span>
        <span>
          <i className="legend-bep-cost" aria-hidden="true" />
          {T.costs.bepChartCost}
        </span>
        <span>
          <i className="legend-bep-point" aria-hidden="true" />
          {T.costs.bepChartPoint}
        </span>
        <span>
          <i className="legend-bep-current" aria-hidden="true" />
          {T.costs.bepChartCurrent}
        </span>
      </div>
      <details>
        <summary>{T.costs.bepChartTableTitle}</summary>
        <div className="table-scroll" tabIndex={0} role="region" aria-label={T.costs.bepChartTableTitle}>
          <table data-testid="bep-chart-table">
            <thead>
              <tr>
                <th>{T.costs.bepChartRow}</th>
                <th className="amount">{T.costs.bepChartAxis}</th>
                <th className="amount">{T.costs.bepChartCostAt}</th>
              </tr>
            </thead>
            <tbody>
              <tr data-testid="bep-row-start">
                <td>{T.costs.bepChartStart}</td>
                <td className="amount">{formatRupiah(c0.x)}</td>
                <td className="amount">{formatRupiah(c0.y)}</td>
              </tr>
              {rows.map((r) => (
                <tr key={r.id} data-testid={r.id}>
                  <td>{r.label}</td>
                  <td className="amount">{formatRupiah(r.x)}</td>
                  <td className="amount">{formatRupiah(r.cost)}</td>
                </tr>
              ))}
              <tr data-testid="bep-row-end">
                <td>{T.costs.bepChartEnd}</td>
                <td className="amount">{formatRupiah(c1.x)}</td>
                <td className="amount">{formatRupiah(c1.y)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
