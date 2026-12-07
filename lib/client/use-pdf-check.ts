/** State for the PDF check on the public verification page. */
import { useState, type ChangeEvent } from "react";
import { checkPdfFile, type PdfCheckResult } from "./pdf-check";

export function usePdfCheck(expectedFileHash: string | null) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<PdfCheckResult | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setChecking(true);
    setResult(null);
    const res = await checkPdfFile(file, expectedFileHash);
    setChecking(false);
    setResult(res);
  }

  return { checking, result, fileName, onFileChange };
}
