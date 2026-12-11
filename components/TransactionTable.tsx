/**
 * Transactions of one month as a compact list grouped by date (artboard "Catat").
 * Locked months show no edit/delete buttons. Display only: grouping is presentation of the rows
 * prop as given (same order, same data).
 */
import type { ReactNode } from "react";
import { T } from "@/lib/text";
import { formatRupiah, shortDate } from "@/lib/client/format";
import type { MonthLock, TransactionItem } from "@/lib/client/data";

export interface TransactionTableProps {
  rows: TransactionItem[];
  lock: MonthLock;
  onEdit: (row: TransactionItem) => void;
  onDelete: (id: string) => void;
}

/** Ikon garis buatan sendiri. */
function Icon({ size, stroke = 2, children }: { size: number; stroke?: number; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const TYPE_ICON: Record<string, string> = {
  in: "M17 7L7 17M7 9v8h8",
  out: "M7 17L17 7M9 7h8v8",
  prive: "M4 8h14a2 2 0 012 2v8a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h11M16 14h.01",
};

/** "Selasa, 8 Des 2026" dari "2026-12-08" (hari dihitung dari tanggal kalender, tanpa zona waktu). */
function dayLabel(date: string): string {
  const [y = NaN, m = NaN, d = NaN] = date.split("-").map(Number);
  const name = T.list.dayNames[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return name ? `${name}, ${shortDate(date)}` : shortDate(date);
}

/** Kelompokkan baris berurutan yang tanggalnya sama; urutan dari props tidak diubah. */
function groupByDate(rows: TransactionItem[]): { date: string; rows: TransactionItem[] }[] {
  const groups: { date: string; rows: TransactionItem[] }[] = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    if (last && last.date === r.trx_date) last.rows.push(r);
    else groups.push({ date: r.trx_date, rows: [r] });
  }
  return groups;
}

function categoryText(r: TransactionItem): string {
  if (r.type !== "out") return "";
  return r.category ? (T.categoriesShort[r.category] ?? r.category) : T.list.uncategorized;
}

export function TransactionTable({ rows, lock, onEdit, onDelete }: TransactionTableProps) {
  const locked = lock !== "open";
  return (
    <section className="transaction-list" data-testid="transaction-list" data-lock={lock}>
      <div className="section-head">
        <h2>{T.list.title}</h2>
        <p className="list-meta">{T.countLabel(rows.length)}</p>
      </div>
      {lock === "sealed" && (
        <p className="lock-note" data-testid="lock-note">
          {T.list.lockedSealed}
        </p>
      )}
      {lock === "pending" && (
        <p className="lock-note" data-testid="lock-note">
          {T.list.lockedPending}
        </p>
      )}
      {rows.length === 0 ? (
        <div className="empty-state">
          <p data-testid="transaction-empty">{T.list.empty}</p>
          {!locked && <p className="hint">{T.list.emptyHint}</p>}
        </div>
      ) : (
        <>
          <div className="trx-scroll" tabIndex={0} role="region" aria-label={T.list.scrollLabel}>
            {groupByDate(rows).map((g, gi) => (
              <div key={`${g.date}-${gi}`} className="trx-group">
                <div className="trx-group-head">
                  <span>{dayLabel(g.date)}</span>
                  <span className="trx-group-count">{T.countLabel(g.rows.length)}</span>
                </div>
                <ul className="trx-items">
                  {g.rows.map((r) => (
                    <li key={r.id} className={`trx-item trx-${r.type}`} data-testid="transaction-row" data-id={r.id} data-type={r.type}>
                      <span className="trx-icon" aria-hidden="true">
                        <Icon size={18}>
                          <path d={TYPE_ICON[r.type] ?? TYPE_ICON.in} />
                        </Icon>
                      </span>
                      <div className="trx-text">
                        <p className="trx-title">
                          {r.item}
                          {r.source === "sample" && <span className="sample-tag"> ({T.common.sampleData})</span>}
                        </p>
                        <p className="trx-meta">
                          <span className="trx-type">{T.types[r.type] ?? r.type}</span>
                          <span className="trx-meta-part">{T.channels[r.channel] ?? r.channel}</span>
                          {/* Selalu ada (data-testid); kosong untuk Pemasukan dan Prive, pemisah " · " dari CSS. */}
                          <span
                            className={`trx-meta-part${r.type === "out" && !r.category ? " uncategorized" : ""}`}
                            data-testid="transaction-category"
                            data-category={r.category ?? ""}
                          >
                            {categoryText(r)}
                          </span>
                          {r.quantity !== null && <span className="trx-meta-part">{T.list.quantityLabel(r.quantity)}</span>}
                          {r.note && <span className="trx-meta-part">{r.note}</span>}
                        </p>
                      </div>
                      {/* Tanda + / − ditambahkan lewat CSS supaya isi teks nominal tetap angka saja. */}
                      <p className="trx-amount" data-testid="transaction-amount">
                        {formatRupiah(r.amount)}
                      </p>
                      <div className="trx-actions">
                        {locked ? (
                          <span className="locked-tag" data-testid="transaction-locked">
                            <Icon size={14}>
                              <rect x="5" y="10" width="14" height="10" rx="2" />
                              <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                            </Icon>
                            {T.common.locked}
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => onEdit(r)}
                              aria-label={T.list.editAria}
                              title={T.list.edit}
                              data-testid="transaction-edit"
                            >
                              <Icon size={16} stroke={1.9}>
                                <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
                              </Icon>
                            </button>
                            <button
                              type="button"
                              className="icon-btn icon-btn-danger"
                              onClick={() => onDelete(r.id)}
                              aria-label={T.list.deleteAria}
                              title={T.list.delete}
                              data-testid="transaction-delete"
                            >
                              <Icon size={16} stroke={1.9}>
                                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                              </Icon>
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="trx-scroll-hint">{T.list.scrollHint}</p>
        </>
      )}
    </section>
  );
}
