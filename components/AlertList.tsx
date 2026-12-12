/** Cash-low and spending-spike alerts (SPEC 16.5). Display only. */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { CashAlert, SpendAlert } from "@/lib/metrics/alerts";

export function AlertList({ cash, spend }: { cash: CashAlert; spend: SpendAlert }) {
  const spendText =
    spend.kind === "insufficient-data"
      ? T.dashboard.spendInsufficient
      : spend.kind === "spike"
        ? T.dashboard.spendSpike(formatRupiah(spend.thisWeek), spend.percentLabel, formatRupiah(spend.baseline))
        : T.dashboard.spendOk;
  const warn = cash.kind !== "ok" || spend.kind === "spike";
  return (
    <section className={`alerts ${warn ? "alerts-warn" : "alerts-ok"}`} data-testid="alerts">
      {/* Ikon buatan sendiri: segitiga peringatan, atau centang bila tidak ada peringatan. */}
      <svg
        className="alerts-icon"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {warn ? (
          <>
            <path d="M12 3l10 18H2z" />
            <path d="M12 10v4M12 17v.5" />
          </>
        ) : (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="m8 12.5 2.5 2.5L16 9.5" />
          </>
        )}
      </svg>
      <div className="alerts-body">
        <h2>{T.dashboard.alertsTitle}</h2>
        <ul>
          <li data-testid="alert-cash" data-kind={cash.kind}>
            {cash.kind === "empty" ? (
              T.dashboard.cashEmpty
            ) : cash.kind === "low" ? (
              <>
                {T.dashboard.cashLowBefore} <strong>{T.dashboard.cashLowDays(cash.days)}</strong> {T.dashboard.cashLowAfter}
              </>
            ) : (
              T.dashboard.cashOk
            )}
          </li>
          <li data-testid="alert-spend" data-kind={spend.kind}>
            {spendText}
          </li>
        </ul>
        <p className="note">{T.dashboard.alertsNote}</p>
      </div>
    </section>
  );
}
