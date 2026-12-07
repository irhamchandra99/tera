/** Cash-low and spending-spike alerts (SPEC 16.5). Display only. */
import { T } from "@/lib/text";
import { formatRupiah } from "@/lib/client/format";
import type { CashAlert, SpendAlert } from "@/lib/metrics/alerts";

export function AlertList({ cash, spend }: { cash: CashAlert; spend: SpendAlert }) {
  const cashText = cash.kind === "empty" ? T.dashboard.cashEmpty : cash.kind === "low" ? T.dashboard.cashLow(cash.days) : T.dashboard.cashOk;
  const spendText =
    spend.kind === "insufficient-data"
      ? T.dashboard.spendInsufficient
      : spend.kind === "spike"
        ? T.dashboard.spendSpike(formatRupiah(spend.thisWeek), spend.percentLabel, formatRupiah(spend.baseline))
        : T.dashboard.spendOk;
  return (
    <section className="alerts" data-testid="alerts">
      <h2>{T.dashboard.alertsTitle}</h2>
      <ul>
        <li className={cash.kind === "ok" ? "alert-ok" : "alert-warn"} data-testid="alert-cash" data-kind={cash.kind}>
          {cashText}
        </li>
        <li className={spend.kind === "spike" ? "alert-warn" : "alert-ok"} data-testid="alert-spend" data-kind={spend.kind}>
          {spendText}
        </li>
      </ul>
      <p className="hint">{T.dashboard.alertsNote}</p>
    </section>
  );
}
