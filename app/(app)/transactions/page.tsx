"use client";
/** Transactions page: glue between hooks (lib/client) and display components. */
import { useState } from "react";
import { MonthPicker } from "@/components/MonthPicker";
import { MonthSummary } from "@/components/MonthSummary";
import { Notice } from "@/components/Notice";
import { TransactionForm } from "@/components/TransactionForm";
import { TransactionTable } from "@/components/TransactionTable";
import { useApp } from "@/lib/client/app-context";
import { currentPeriod, monthLabel, shiftPeriod, todayJakarta } from "@/lib/client/format";
import { useMonthData } from "@/lib/client/use-month-data";
import { useTransactionEditor } from "@/lib/client/use-transaction-editor";
import { T } from "@/lib/text";

export default function TransactionsPage() {
  const { business } = useApp();
  const [period, setPeriod] = useState(() => currentPeriod());
  const month = useMonthData(business.id, business.openingCash, period);
  const editor = useTransactionEditor(business.id, month.reload);

  return (
    <div className="trx-page">
      <div className="page-head">
        <div>
          <h1>{T.transactionsPage.title}</h1>
          <p className="page-subtitle">{T.transactionsPage.subtitle}</p>
        </div>
        <MonthPicker
          period={period}
          label={monthLabel(period)}
          onChange={setPeriod}
          onPrevious={() => setPeriod((p) => shiftPeriod(p, -1))}
          onNext={() => setPeriod((p) => shiftPeriod(p, 1))}
        />
      </div>

      <div className="trx-layout">
        <div className="trx-form-col">
          <TransactionForm
            mode={editor.editingId ? "edit" : "new"}
            values={editor.values}
            errors={editor.errors}
            saving={editor.saving}
            maxDate={todayJakarta()}
            onChange={editor.change}
            onSubmit={editor.submit}
            onCancel={editor.cancelEdit}
          />
          {editor.feedback && <Notice kind={editor.feedback.kind} message={editor.feedback.message} testId="transaction-feedback" />}
        </div>

        <div className="trx-main-col">
          {month.error && <Notice kind="error" message={month.error} testId="month-error" />}
          {month.loading ? (
            <p className="loading-card" data-testid="month-loading">
              {T.common.loading}
            </p>
          ) : (
            <>
              {month.summary && <MonthSummary summary={month.summary} />}
              <TransactionTable rows={month.transactions} lock={month.lock} onEdit={editor.startEdit} onDelete={editor.remove} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
