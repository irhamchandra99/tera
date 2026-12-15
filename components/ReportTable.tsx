/**
 * Daftar laporan: baris ringkas (pola yang sama dengan daftar transaksi) supaya tujuh informasi per
 * laporan muat tanpa digeser ke samping. Status, ID dokumen, tautan Etherscan, aksi. Display only.
 */
import type { ReactNode } from "react";
import { T } from "@/lib/text";
import { etherscanTxUrl, monthLabel } from "@/lib/client/format";
import type { ReportItem } from "@/lib/client/data";
import type { DataCheckView } from "@/lib/client/data-check-api";
import { CopyButton } from "./CopyButton";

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
  /** Laporan yang baru saja disegel: barisnya diberi latar hijau samar. */
  highlightDocId?: string | null;
}

/** Ikon garis buatan sendiri. */
function Icon({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Panah keluar: tautan membuka tab baru. */
function ExternalIcon() {
  return (
    <>
      <Icon size={14}>
        <path d="M8 16 17 7M9.5 7H17v7.5" />
      </Icon>
      <span className="sr-only"> {T.reports.newTab}</span>
    </>
  );
}

type Tone = "sealed" | "pending" | "mismatch" | "other";

const BADGE_ICON: Record<Tone, ReactNode> = {
  sealed: <path d="m8 12.5 2.5 2.5L16 9.5" />,
  pending: <path d="M12 7v5l3 2" />,
  mismatch: <path d="m9 9 6 6M15 9l-6 6" />,
  other: <path d="M12 11v5M12 7.6v.1" />,
};

/** Status laporan; hasil "Periksa data" yang berbeda mengalahkan "Tersegel". */
function toneOf(status: string, check: DataCheckView | undefined): Tone {
  if (status === "sealed") return check?.kind === "mismatch" ? "mismatch" : "sealed";
  return status === "pending" ? "pending" : "other";
}

function sealedAtText(value: string): string {
  return new Date(value).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
  highlightDocId = null,
}: ReportTableProps) {
  return (
    <section className="report-list" data-testid="report-list">
      <h2>{T.reports.listTitle}</h2>
      {reports.length === 0 ? (
        <div className="empty-state">
          <p data-testid="report-empty">{T.reports.empty}</p>
          <p className="hint">{T.reports.emptyHint}</p>
        </div>
      ) : (
        <ul className="report-items">
          {reports.map((r) => {
            const url = etherscanTxUrl(r.txHash);
            const verifyPath = r.docId ? `/v/${encodeURIComponent(r.docId)}` : null;
            const monthly = r.kind === "monthly";
            const check = monthly ? dataChecks[r.period] : undefined;
            const tone = toneOf(r.status, check);
            return (
              <li
                key={r.id}
                className={`report-item report-${tone}${r.docId === highlightDocId ? " is-new" : ""}`}
                data-testid="report-row"
                data-status={r.status}
                data-doc-id={r.docId}
              >
                <span className="report-icon" aria-hidden="true">
                  <Icon size={18}>
                    <path d="M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5Z" />
                    <path d="M13.5 3.5v5h5M9 13h6M9 16.5h4" />
                  </Icon>
                </span>
                <div className="report-text">
                  <div className="report-head">
                    <h3>{monthly ? monthLabel(r.period) : r.period}</h3>
                    <span className={`status-badge status-${tone}`}>
                      <Icon size={14}>
                        <circle cx="12" cy="12" r="9" />
                        {BADGE_ICON[tone]}
                      </Icon>
                      <span data-testid="report-status">
                        {tone === "mismatch" ? T.reports.statusMismatch : (T.reports.statuses[r.status] ?? r.status)}
                      </span>
                    </span>
                  </div>
                  <p className="report-meta">
                    <span>{T.reports.kinds[r.kind] ?? r.kind}</span>
                    {verifyPath && (
                      <span className="report-doc">
                        <span className="sr-only">{T.reports.docId}: </span>
                        <code data-testid="report-doc-id">{r.docId}</code>
                        <CopyButton value={() => new URL(verifyPath, window.location.origin).href} label={T.reports.docId} showStatus />
                      </span>
                    )}
                    {url && (
                      <span>
                        <a
                          href={url}
                          title={r.txHash ?? undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="report-etherscan"
                        >
                          {T.reports.viewOnChain}
                          <ExternalIcon />
                        </a>
                      </span>
                    )}
                    {r.sealedAt && (
                      <span>
                        {T.reports.sealedAt} {sealedAtText(r.sealedAt)}
                      </span>
                    )}
                  </p>
                </div>
                <div className="report-actions">
                  {verifyPath && (
                    <a className="btn btn-verify" href={verifyPath} target="_blank" rel="noopener" data-testid="report-verify-link">
                      {T.reports.openVerify}
                      <ExternalIcon />
                    </a>
                  )}
                  {r.status === "sealed" && (
                    <button type="button" disabled={downloading !== null} onClick={() => onDownload(r.period)} data-testid="report-download">
                      {downloading === r.period ? T.reports.downloadingPdf : T.reports.downloadPdf}
                    </button>
                  )}
                  {r.status === "sealed" && monthly && (
                    <button
                      type="button"
                      className="btn-check"
                      disabled={checkingData !== null}
                      onClick={() => onCheckData(r.period)}
                      data-testid="report-check-data"
                    >
                      {checkingData === r.period ? T.reports.checkingData : T.reports.checkData}
                    </button>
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
                </div>
                {r.status === "sealed" && downloadErrors[r.period] && (
                  <p className="data-check data-check-error" role="alert" data-testid="report-download-error">
                    {downloadErrors[r.period]}
                  </p>
                )}
                {r.status === "sealed" && check && (
                  <p className={`data-check data-check-${check.kind}`} role="status" data-testid="report-data-result" data-result={check.kind}>
                    {check.message}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
