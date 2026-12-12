/**
 * Cost analysis for the selected month (SPEC 16.6): revenue - HPP = gross profit, then fixed and
 * other cost down to net profit, and the BEP (always labelled "Estimasi"). Display only: every
 * number comes from props (lib/metrics/costs.ts via lib/client/dashboard.ts).
 * Dua keadaan: BEP terhitung = kartu gelap + grafik (`children`); BEP null = kotak alasan.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { BreakEvenPosition } from "@/lib/metrics/charts";
import type { CostBreakdown } from "@/lib/metrics/costs";

export interface CostCardsProps {
  breakdown: CostBreakdown;
  position: BreakEvenPosition | null;
  isCurrentMonth: boolean;
  /** Bulan berisi data contoh: tampilkan label "Data contoh" (bila bukan bulan berjalan). */
  sample?: boolean;
  /** Grafik BEP, di samping kartu BEP. */
  children?: ReactNode;
}

function Position({ position }: { position: BreakEvenPosition }) {
  // Arah sudah disebut "lebih" / "kurang", jadi tanda +/- di persen tidak diulang.
  const percent = position.label.replace(/^[+-]/, "");
  return (
    <p className="bep-position" data-testid="cost-bep-position" data-status={position.status}>
      {position.status === "equal" ? (
        T.costs.equal
      ) : (
        <>
          {position.status === "above" ? T.costs.aboveLead : T.costs.belowLead} <strong>{formatRupiah(Math.abs(position.diff))}</strong>
          {` (${percent}).`}
        </>
      )}
    </p>
  );
}

export function CostCards({ breakdown: b, position, isCurrentMonth, sample = false, children }: CostCardsProps) {
  const items = [
    ["cost-revenue", "", T.costs.revenue, b.revenue],
    ["cost-cogs", "−", T.costs.cogs, b.cogs],
    ["cost-gross-profit", "=", T.costs.grossProfit, b.grossProfit],
    ["cost-fixed", "−", T.costs.fixedCost, b.fixedCost],
    ["cost-other", "−", T.costs.otherCost, b.otherCost],
    ["cost-net-profit", "=", T.costs.netProfit, b.netProfit],
  ] as const;
  const hasBep = b.breakEven !== null;

  return (
    <section className={`cost-analysis${hasBep ? " has-bep" : ""}`} data-testid="cost-analysis">
      <div className="section-head">
        <h2>{T.costs.title}</h2>
        {isCurrentMonth ? (
          <p className="note">{T.costs.untilToday}</p>
        ) : (
          sample && <span className="sample-badge">{T.common.sampleData}</span>
        )}
      </div>

      <div className="cost-flow">
        {items.map(([testId, op, label, value]) => (
          <article key={testId} className={`cost-step${op === "=" ? " cost-result" : ""}`} data-testid={testId}>
            <h3>
              {op} {label}
            </h3>
            <p className={`cost-value${value < 0 ? " negative" : ""}`}>{formatRupiah(value)}</p>
          </article>
        ))}
      </div>
      {/* Rumus hanya benar bila semua pengeluaran sudah berkategori. */}
      {!hasBep && !b.incomplete && <p className="note cost-formula">{T.costs.formula}</p>}

      {b.incomplete && (
        <p className="cost-incomplete" role="status" data-testid="cost-incomplete" data-count={b.uncategorizedCount}>
          {T.costs.incompleteLead(b.uncategorizedCount, formatRupiah(b.uncategorized))}{" "}
          <Link href="/transactions">{T.costs.incompleteLink}</Link> {T.costs.incompleteTail}
        </p>
      )}

      {b.breakEven !== null ? (
        <div className="bep-layout">
          <article className="bep-card" data-testid="cost-bep" data-reason="">
            <div className="bep-card-head">
              <h3>{T.costs.breakEven}</h3>
              <span className="badge-estimate" data-testid="cost-bep-estimate">
                {T.costs.estimate}
              </span>
            </div>
            <p className="bep-value" data-testid="cost-bep-value">
              {formatRupiah(b.breakEven)} <small>{T.costs.perMonth}</small>
            </p>
            {position && <Position position={position} />}
            <p className="bep-note" data-testid="cost-bep-note">
              {T.costs.breakEvenNote}
            </p>
          </article>
          {children}
        </div>
      ) : (
        <article className="bep-empty" data-testid="cost-bep" data-reason={b.breakEvenReason ?? ""}>
          <span className="badge-estimate" data-testid="cost-bep-estimate">
            {T.costs.estimate}
          </span>
          <div>
            <h3>{T.costs.breakEven}</h3>
            <p className="bep-reason" data-testid="cost-bep-reason">
              {T.costs.reasons[b.breakEvenReason ?? ""] ?? ""}
            </p>
            <p className="note" data-testid="cost-bep-note">
              {T.costs.breakEvenNote}
            </p>
          </div>
        </article>
      )}
    </section>
  );
}
