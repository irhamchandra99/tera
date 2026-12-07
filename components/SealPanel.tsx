/** "Segel bulan ..." button with the last seal result. Display only. */
import { T } from "@/lib/text";
import { etherscanTxUrl } from "@/lib/client/format";
import type { SealResult } from "@/lib/client/seal-api";
import { Notice } from "./Notice";

export interface SealPanelProps {
  monthLabel: string;
  busy: boolean;
  result: SealResult | null;
  onSeal: () => void;
}

export function SealPanel({ monthLabel, busy, result, onSeal }: SealPanelProps) {
  const url = result && result.kind !== "error" ? etherscanTxUrl(result.report.txHash) : null;
  return (
    <section className="seal-panel" data-testid="seal-panel">
      <h2>{T.reports.sealSection}</h2>
      <button type="button" onClick={onSeal} disabled={busy} data-testid="seal-button">
        {T.sealButton(monthLabel)}
      </button>
      {busy && <Notice kind="info" message={T.reports.sealing} testId="seal-busy" />}
      {result?.kind === "sealed" && <Notice kind="success" message={`${result.message} (${result.report.docId})`} testId="seal-result" />}
      {result?.kind === "pending" && <Notice kind="info" message={`${result.message} (${result.report.docId})`} testId="seal-result" />}
      {result?.kind === "error" && <Notice kind="error" message={result.message} testId="seal-error" />}
      {url && (
        <p>
          <a href={url} target="_blank" rel="noopener noreferrer" data-testid="seal-etherscan">
            {T.reports.etherscan}
          </a>
        </p>
      )}
      <p className="hint">{T.reports.honesty}</p>
    </section>
  );
}
