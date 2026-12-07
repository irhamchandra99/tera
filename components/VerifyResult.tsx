/** Public verification result. Display only (also usable in server components). */
import { T } from "@/lib/text";
import type { PublicAnswer } from "@/lib/verify/server";

export interface VerifyResultProps {
  answer: PublicAnswer;
}

function Row({ label, value, testId, mono }: { label: string; value: string | null | undefined; testId: string; mono?: boolean }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd data-testid={testId}>{mono && value ? <code>{value}</code> : (value ?? "-")}</dd>
    </div>
  );
}

export function VerifyResult({ answer }: VerifyResultProps) {
  const status = answer.status;
  const a = status === "rate-limited" ? null : answer;
  return (
    <section className={`verify-result verify-${status}`} data-testid="verify-result" data-status={status}>
      <h1 data-testid="verify-status">{T.verify.statuses[status]}</h1>
      <p data-testid="verify-explain">{T.verify.explain[status]}</p>

      {a && a.docId && (
        <dl>
          <Row label={T.verify.docId} value={a.docId} testId="verify-doc-id" />
          <Row label={T.verify.kind} value={a.kind ? T.reports.kinds[a.kind] : null} testId="verify-kind" />
          <Row label={T.verify.period} value={a.periodLabel} testId="verify-period" />
          {a.coveredUntilLabel && <Row label="" value={T.verify.coveredUntil(a.coveredUntilLabel)} testId="verify-covered-until" />}
          {a.sealedAt !== undefined && (
            <Row
              label={T.verify.sealedAt}
              value={a.sealedAt ? new Date(a.sealedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB" : null}
              testId="verify-sealed-at"
            />
          )}
          {a.dataHash !== undefined && <Row label={T.verify.dataHash} value={a.dataHash} testId="verify-data-hash" mono />}
          {a.fileHash !== undefined && <Row label={T.verify.fileHash} value={a.fileHash} testId="verify-file-hash" mono />}
          {a.txHash !== undefined && (
            <div>
              <dt>{T.verify.tx}</dt>
              <dd data-testid="verify-tx">
                {a.etherscanUrl ? (
                  <a href={a.etherscanUrl} target="_blank" rel="noopener noreferrer" data-testid="verify-etherscan">
                    <code>{a.txHash}</code>
                  </a>
                ) : (
                  "-"
                )}
              </dd>
            </div>
          )}
          {a.contractAddress && <Row label={T.verify.contract} value={a.contractAddress} testId="verify-contract" mono />}
        </dl>
      )}

      {a && a.onChain !== undefined && (
        <div className="on-chain" data-testid="verify-on-chain">
          <h2>{T.verify.onChainTitle}</h2>
          {a.onChain === null ? (
            <p data-testid="verify-on-chain-none">{T.verify.onChainNone}</p>
          ) : (
            <dl>
              <Row label={T.verify.dataHash} value={a.onChain.dataHash} testId="verify-chain-data-hash" mono />
              <Row label={T.verify.fileHash} value={a.onChain.fileHash} testId="verify-chain-file-hash" mono />
              <Row
                label={T.verify.sealedAt}
                value={a.onChain.sealedAt ? new Date(a.onChain.sealedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB" : null}
                testId="verify-chain-sealed-at"
              />
            </dl>
          )}
        </div>
      )}
    </section>
  );
}
