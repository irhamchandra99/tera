/** List of reports with status, docId, and Etherscan link. Display only. */
import { T } from "@/lib/text";
import { etherscanTxUrl, monthLabel, shortHash } from "@/lib/client/format";
import type { ReportItem } from "@/lib/client/data";
import type { DataCheckView } from "@/lib/client/data-check-api";

export interface ReportTableProps {
  reports: ReportItem[];
  busyPeriod: string | null;
  resendable: string[];
  onCheck: (period: string) => void;
  onResend: (period: string) => void;
  /** Owner data check (Tahap 7): results per period and the period being checked. */
  dataChecks: Record<string, DataCheckView>;
  checkingData: string | null;
  onCheckData: (period: string) => void;
  /** Download of the stored PDF (Tahap 6). */
  downloading: string | null;
  downloadErrors: Record<string, string>;
  onDownload: (period: string) => void;
}

export function ReportTable({
  reports,
  busyPeriod,
  resendable,
  onCheck,
  onResend,
  dataChecks,
  checkingData,
  onCheckData,
  downloading,
  downloadErrors,
  onDownload,
}: ReportTableProps) {
  return (
    <section className="report-list" data-testid="report-list">
      <h2>{T.reports.listTitle}</h2>
      {reports.length === 0 ? (
        <p data-testid="report-empty">{T.reports.empty}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{T.reports.kind}</th>
              <th>{T.reports.period}</th>
              <th>{T.reports.status}</th>
              <th>{T.reports.docId}</th>
              <th>{T.reports.tx}</th>
              <th>{T.reports.sealedAt}</th>
              <th>{T.reports.actions}</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => {
              const url = etherscanTxUrl(r.txHash);
              const monthly = r.kind === "monthly";
              return (
                <tr key={r.id} data-testid="report-row" data-status={r.status} data-doc-id={r.docId}>
                  <td>{T.reports.kinds[r.kind] ?? r.kind}</td>
                  <td>{monthly ? monthLabel(r.period) : r.period}</td>
                  <td data-testid="report-status">{T.reports.statuses[r.status] ?? r.status}</td>
                  <td data-testid="report-doc-id">{r.docId}</td>
                  <td>
                    {url ? (
                      <a href={url} target="_blank" rel="noopener noreferrer" data-testid="report-etherscan">
                        {shortHash(r.txHash)}
                      </a>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td>{r.sealedAt ? new Date(r.sealedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "-"}</td>
                  <td>
                    {r.status === "sealed" && (
                      <>
                        <button type="button" disabled={downloading !== null} onClick={() => onDownload(r.period)} data-testid="report-download">
                          {downloading === r.period ? T.reports.downloadingPdf : T.reports.downloadPdf}
                        </button>
                        {downloadErrors[r.period] && (
                          <span className="data-check data-check-error" data-testid="report-download-error">
                            {downloadErrors[r.period]}
                          </span>
                        )}
                      </>
                    )}
                    {r.status === "sealed" && monthly && (
                      <>
                        <button type="button" disabled={checkingData !== null} onClick={() => onCheckData(r.period)} data-testid="report-check-data">
                          {checkingData === r.period ? T.reports.checkingData : T.reports.checkData}
                        </button>
                        {dataChecks[r.period] && (
                          <span
                            className={`data-check data-check-${dataChecks[r.period]?.kind}`}
                            data-testid="report-data-result"
                            data-result={dataChecks[r.period]?.kind}
                          >
                            {dataChecks[r.period]?.message}
                          </span>
                        )}
                      </>
                    )}
                    {r.status === "pending" && monthly && (
                      <>
                        <button type="button" disabled={busyPeriod !== null} onClick={() => onCheck(r.period)} data-testid="report-check">
                          {T.reports.checkStatus}
                        </button>
                        {resendable.includes(r.period) && (
                          <button type="button" disabled={busyPeriod !== null} onClick={() => onResend(r.period)} data-testid="report-resend">
                            {T.reports.resend}
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
