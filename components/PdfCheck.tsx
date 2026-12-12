/** File picker and result for the PDF check. Display only. */
import type { ChangeEvent } from "react";
import { T } from "@/lib/text";
import type { PdfCheckResult } from "@/lib/client/pdf-check";
import { HashValue } from "./HashValue";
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
  const compared = result && result.kind !== "invalid" ? result : null;
  return (
    <section className="pdf-check" data-testid="pdf-check">
      <h2>{T.verify.pdfTitle}</h2>
      {!available ? (
        <p data-testid="pdf-unavailable">{T.verify.pdfUnavailable}</p>
      ) : (
        <>
          <p className="pdf-help">{T.verify.pdfHelp}</p>
          {compared && (
            <div className={`pdf-result is-${compared.kind}`} role={compared.kind === "match" ? "status" : "alert"}>
              <p className="pdf-result-title">{compared.kind === "match" ? T.verify.pdfMatchTitle : T.verify.pdfMismatchTitle}</p>
              <p className="pdf-result-text">
                {fileName && (
                  <>
                    <span data-testid="pdf-file-name">{fileName}</span>
                    {" · "}
                  </>
                )}
                <span data-testid={`pdf-result-${compared.kind}`}>{compared.kind === "match" ? T.verify.pdfMatch : T.verify.pdfMismatch}</span>
              </p>
              <div className="hash" data-testid="pdf-computed">
                <span>{T.verify.pdfComputed}: </span>
                <HashValue value={compared.computed} label={T.verify.pdfComputed} full={compared.kind === "mismatch"} />
              </div>
            </div>
          )}
          {!compared && fileName && (
            <p className="pdf-name" data-testid="pdf-file-name">
              {fileName}
            </p>
          )}
          {checking && <Notice kind="info" message={T.verify.pdfChecking} testId="pdf-checking" />}
          {result?.kind === "invalid" && <Notice kind="error" message={INVALID[result.reason] ?? T.verify.pdfReadFailed} testId="pdf-result-invalid" />}
          {/* Input asli menutupi kotak (transparan), jadi klik, keyboard, dan seret file tetap bawaan browser. */}
          <div className={`pdf-picker${compared ? " is-compact" : ""}`}>
            {!compared && (
              <svg
                viewBox="0 0 24 24"
                width="26"
                height="26"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
              </svg>
            )}
            <label htmlFor="pdf-file">{compared ? T.verify.pdfAgain : T.verify.pdfInput}</label>
            {!compared && <span className="pdf-picker-hint">{T.verify.pdfClick}</span>}
            <input id="pdf-file" type="file" accept="application/pdf,.pdf" onChange={onFileChange} data-testid="pdf-input" />
          </div>
          {!compared && (
            <label htmlFor="pdf-file" className="btn btn-secondary pdf-choose">
              {T.verify.pdfChoose}
            </label>
          )}
          <p className="note">{T.verify.pdfNote}</p>
        </>
      )}
    </section>
  );
}
