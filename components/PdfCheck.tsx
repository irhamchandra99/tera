/** File picker and result for the PDF check. Display only. */
import type { ChangeEvent } from "react";
import { T } from "@/lib/text";
import type { PdfCheckResult } from "@/lib/client/pdf-check";
import { Notice } from "./Notice";

export interface PdfCheckProps {
  available: boolean;
  checking: boolean;
  fileName: string | null;
  result: PdfCheckResult | null;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
}

const INVALID: Record<string, string> = {
  "not-pdf": T.verify.pdfNotPdf,
  "too-large": T.verify.pdfTooLarge,
  "read-failed": T.verify.pdfReadFailed,
  "no-expected": T.verify.pdfUnavailable,
};

export function PdfCheck({ available, checking, fileName, result, onFileChange }: PdfCheckProps) {
  return (
    <section className="pdf-check" data-testid="pdf-check">
      <h2>{T.verify.pdfTitle}</h2>
      {!available ? (
        <p data-testid="pdf-unavailable">{T.verify.pdfUnavailable}</p>
      ) : (
        <>
          <p className="hint">{T.verify.pdfHelp}</p>
          <label>
            {T.verify.pdfInput}
            <input type="file" accept="application/pdf,.pdf" onChange={onFileChange} data-testid="pdf-input" />
          </label>
          {fileName && <p data-testid="pdf-file-name">{fileName}</p>}
          {checking && <Notice kind="info" message={T.verify.pdfChecking} testId="pdf-checking" />}
          {result?.kind === "match" && <Notice kind="success" message={T.verify.pdfMatch} testId="pdf-result-match" />}
          {result?.kind === "mismatch" && <Notice kind="error" message={T.verify.pdfMismatch} testId="pdf-result-mismatch" />}
          {result?.kind === "invalid" && <Notice kind="error" message={INVALID[result.reason] ?? T.verify.pdfReadFailed} testId="pdf-result-invalid" />}
          {result && result.kind !== "invalid" && (
            <p className="hash" data-testid="pdf-computed">
              {T.verify.pdfComputed}: <code>{result.computed}</code>
            </p>
          )}
          <p className="hint">{T.verify.pdfNote}</p>
        </>
      )}
    </section>
  );
}
