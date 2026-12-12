"use client";
/** Reports page: glue between useReports and display components. */
import { useState } from "react";
import { MonthPicker } from "@/components/MonthPicker";
import { Notice } from "@/components/Notice";
import { ReportTable } from "@/components/ReportTable";
import { SealPanel } from "@/components/SealPanel";
import { useApp } from "@/lib/client/app-context";
import { currentPeriod, monthLabel, shiftPeriod } from "@/lib/client/format";
import { useDataCheck } from "@/lib/client/use-data-check";
import { usePdfDownload } from "@/lib/client/use-pdf-download";
import { useReports } from "@/lib/client/use-reports";
import { T } from "@/lib/text";

export default function ReportsPage() {
  const { business } = useApp();
  // Default: previous month, the usual month to seal (BR-09).
  const [period, setPeriod] = useState(() => shiftPeriod(currentPeriod(), -1));
  const r = useReports(business.id);
  const data = useDataCheck();
  const pdf = usePdfDownload();

  // Hanya untuk tampilan tombol: bulan yang dipilih sudah tersegel.
  const sealed = r.reports.some((x) => x.kind === "monthly" && x.period === period && x.status === "sealed");

  return (
    <div className="reports-page">
      <div className="page-head">
        <div>
          <h1>{T.reports.title}</h1>
          <p className="page-subtitle">{T.reports.subtitle}</p>
        </div>
        <MonthPicker
          period={period}
          label={monthLabel(period)}
          onChange={setPeriod}
          onPrevious={() => setPeriod((p) => shiftPeriod(p, -1))}
          onNext={() => setPeriod((p) => shiftPeriod(p, 1))}
        />
      </div>
      <SealPanel monthLabel={monthLabel(period)} busy={r.busyPeriod !== null} result={r.result} onSeal={() => r.seal(period)} sealed={sealed} />
      {r.loadError && <Notice kind="error" message={r.loadError} testId="report-load-error" />}
      {r.loading ? (
        <p className="loading-card" data-testid="report-loading">
          {T.common.loading}
        </p>
      ) : (
        <ReportTable reports={r.reports} busyPeriod={r.busyPeriod} resendable={r.resendable} onCheck={r.seal}
          onResend={r.resend}
          dataChecks={data.results}
          checkingData={data.checking}
          onCheckData={data.check}
          downloading={pdf.downloading}
          downloadErrors={pdf.errors}
          onDownload={pdf.download}
          highlightDocId={r.result?.kind === "sealed" ? r.result.report.docId : null}
        />
      )}
    </div>
  );
}
