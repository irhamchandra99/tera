/** Kartu segel: penjelasan, tombol "Segel bulan ...", dan hasil segel terakhir. Display only. */
import { T } from "@/lib/text";
import { etherscanTxUrl } from "@/lib/client/format";
import type { SealResult } from "@/lib/client/seal-api";

export interface SealPanelProps {
  monthLabel: string;
  busy: boolean;
  result: SealResult | null;
  onSeal: () => void;
  /** Bulan yang dipilih sudah tersegel: tombol menjadi penanda hijau muda yang tidak bisa ditekan. */
  sealed?: boolean;
}

export function SealPanel({ monthLabel, busy, result, onSeal, sealed = false }: SealPanelProps) {
  const url = result && result.kind !== "error" ? etherscanTxUrl(result.report.txHash) : null;
  const locked = sealed && !busy;
  return (
    <section className="seal-panel" data-testid="seal-panel">
      <div className="seal-body">
        <h2>{T.reports.sealSection}</h2>
        <p className="seal-text">{T.reports.sealDescription(monthLabel)}</p>
        <p className="note">{T.reports.honesty}</p>
        {busy && (
          <p className="seal-note seal-note-busy" role="status" data-testid="seal-busy">
            <span className="spinner" aria-hidden="true" />
            {T.reports.sealing}
          </p>
        )}
        {result?.kind === "error" && (
          <p className="seal-note seal-note-error" role="alert" data-testid="seal-error">
            {result.message}
          </p>
        )}
        {result && result.kind !== "error" && (
          <p className={`seal-note seal-note-${result.kind}`} role="status">
            <span data-testid="seal-result">{`${result.message} (${result.report.docId})`}</span>
            {url && (
              <>
                {" · "}
                <a href={url} target="_blank" rel="noopener noreferrer" data-testid="seal-etherscan">
                  {T.reports.etherscan}
                </a>
              </>
            )}
          </p>
        )}
      </div>
      <button
        type="button"
        className={`seal-button ${locked ? "is-sealed" : "btn-primary"}`}
        onClick={onSeal}
        disabled={busy || locked}
        aria-disabled={busy || locked}
        data-testid="seal-button"
      >
        {busy ? T.reports.sealingShort : sealed ? T.reports.monthSealed(monthLabel) : T.sealButton(monthLabel)}
      </button>
    </section>
  );
}
