/** Transactions of one month. Locked months show no edit/delete buttons. Display only. */
import { T } from "@/lib/text";
import { formatRupiah, shortDate } from "@/lib/client/format";
import type { MonthLock, TransactionItem } from "@/lib/client/data";

export interface TransactionTableProps {
  rows: TransactionItem[];
  lock: MonthLock;
  onEdit: (row: TransactionItem) => void;
  onDelete: (id: string) => void;
}

export function TransactionTable({ rows, lock, onEdit, onDelete }: TransactionTableProps) {
  const locked = lock !== "open";
  return (
    <section className="transaction-list" data-testid="transaction-list" data-lock={lock}>
      <h2>{T.list.title}</h2>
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
        <p data-testid="transaction-empty">{T.list.empty}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{T.list.date}</th>
              <th>{T.list.type}</th>
              <th>{T.list.channel}</th>
              <th>{T.list.category}</th>
              <th>{T.list.item}</th>
              <th>{T.list.quantity}</th>
              <th>{T.list.amount}</th>
              <th>{T.list.actions}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} data-testid="transaction-row" data-id={r.id} data-type={r.type}>
                <td>{shortDate(r.trx_date)}</td>
                <td>{T.types[r.type] ?? r.type}</td>
                <td>{T.channels[r.channel] ?? r.channel}</td>
                <td data-testid="transaction-category" data-category={r.category ?? ""}>
                  {r.type !== "out" ? "-" : r.category ? (T.categoriesShort[r.category] ?? r.category) : T.list.uncategorized}
                </td>
                <td>
                  {r.item}
                  {r.note && <small className="note"> · {r.note}</small>}
                  {r.source === "sample" && <small className="sample-tag"> ({T.common.sampleData})</small>}
                </td>
                <td>{r.quantity ?? "-"}</td>
                <td className="amount" data-testid="transaction-amount">
                  {formatRupiah(r.amount)}
                </td>
                <td>
                  {locked ? (
                    <span data-testid="transaction-locked">{T.common.locked}</span>
                  ) : (
                    <>
                      <button type="button" onClick={() => onEdit(r)} data-testid="transaction-edit">
                        {T.list.edit}
                      </button>
                      <button type="button" onClick={() => onDelete(r.id)} data-testid="transaction-delete">
                        {T.list.delete}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
