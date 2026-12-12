/**
 * Public verification result: status besar (warna, ikon, teks), satu kalimat penjelasan, detail
 * dokumen, lalu catatan blockchain. Display only (also usable in server components).
 */
import type { ReactNode } from "react";
import { T } from "@/lib/text";
import type { PublicAnswer } from "@/lib/verify/server";
import { CopyButton } from "./CopyButton";
import { HashText, HashValue } from "./HashValue";

export interface VerifyResultProps {
  answer: PublicAnswer;
}

function Row({ label, value, testId, children }: { label: string; value: string | null | undefined; testId: string; children?: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd data-testid={testId}>{value ?? "-"}</dd>
      {children}
    </div>
  );
}

function HashRow({ label, value, testId, differs = false }: { label: string; value: string | null | undefined; testId: string; differs?: boolean }) {
  return (
    <div className={`hash-row${differs ? " is-different" : ""}`}>
      <dt>{label}</dt>
      <dd data-testid={testId}>{value ? <HashValue value={value} label={label} full={differs} /> : "-"}</dd>
    </div>
  );
}

function sealedAtText(value: string | null): string | null {
  return value ? new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB" : null;
}

function StatusIcon({ status }: { status: PublicAnswer["status"] }) {
  return (
    <span className="verify-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        {status === "match" ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : status === "mismatch" ? <path d="M7 7l10 10M17 7L7 17" /> : <path d="M12 7v6M12 16.5v.5" />}
      </svg>
    </span>
  );
}

export function VerifyResult({ answer }: VerifyResultProps) {
  const status = answer.status;
  const a = status === "rate-limited" ? null : answer;
  const chain = a?.onChain;
  // Hanya untuk tampilan: baris yang berbeda ditulis lengkap dan diberi warna.
  const dataDiffers = !!chain && !!a?.dataHash && chain.dataHash !== a.dataHash;
  const fileDiffers = !!chain && !!a?.fileHash && chain.fileHash !== a.fileHash;
  return (
    <div className={`verify-result verify-${status}`} data-testid="verify-result" data-status={status}>
      <section className="verify-status">
        <StatusIcon status={status} />
        <div>
          <h2 data-testid="verify-status">{T.verify.statuses[status]}</h2>
          <p data-testid="verify-explain">{T.verify.explain[status]}</p>
        </div>
      </section>

      {a && (a.docId || chain !== undefined) && (
        <div className="verify-cards">
          {a.docId && (
            <section className="verify-card verify-detail">
              <h2>{T.verify.detailTitle}</h2>
              <dl>
                <Row label={T.verify.docId} value={a.docId} testId="verify-doc-id" />
                <Row label={T.verify.kind} value={a.kind ? T.reports.kinds[a.kind] : null} testId="verify-kind" />
                <Row label={T.verify.period} value={a.periodLabel} testId="verify-period">
                  {a.coveredUntilLabel && (
                    <dd className="verify-covered" data-testid="verify-covered-until">
                      {T.verify.coveredUntil(a.coveredUntilLabel)}
                    </dd>
                  )}
                </Row>
                {a.sealedAt !== undefined && <Row label={T.verify.sealedAt} value={sealedAtText(a.sealedAt)} testId="verify-sealed-at" />}
                {a.dataHash !== undefined && <HashRow label={T.verify.dataHash} value={a.dataHash} testId="verify-data-hash" differs={dataDiffers} />}
                {a.fileHash !== undefined && <HashRow label={T.verify.fileHash} value={a.fileHash} testId="verify-file-hash" differs={fileDiffers} />}
                {a.txHash !== undefined && (
                  <div className="hash-row">
                    <dt>{T.verify.tx}</dt>
                    <dd data-testid="verify-tx">
                      {a.etherscanUrl && a.txHash ? (
                        <span className="hash-value">
                          <a href={a.etherscanUrl} target="_blank" rel="noopener noreferrer" data-testid="verify-etherscan">
                            <HashText value={a.txHash} />
                          </a>
                          <CopyButton value={a.txHash} label={T.verify.tx} />
                        </span>
                      ) : (
                        "-"
                      )}
                    </dd>
                  </div>
                )}
                {a.contractAddress && <HashRow label={T.verify.contract} value={a.contractAddress} testId="verify-contract" />}
              </dl>
            </section>
          )}

          {chain !== undefined && (
            <section className="verify-card on-chain" data-testid="verify-on-chain">
              <h2>{T.verify.onChainTitle}</h2>
              {chain === null ? (
                <p data-testid="verify-on-chain-none">{T.verify.onChainNone}</p>
              ) : (
                <dl>
                  <HashRow label={T.verify.dataHash} value={chain.dataHash} testId="verify-chain-data-hash" differs={dataDiffers} />
                  <HashRow label={T.verify.fileHash} value={chain.fileHash} testId="verify-chain-file-hash" differs={fileDiffers} />
                  <Row label={T.verify.sealedAt} value={sealedAtText(chain.sealedAt)} testId="verify-chain-sealed-at" />
                </dl>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
