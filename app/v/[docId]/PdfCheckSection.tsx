"use client";
/** Glue: PDF check hook + display component. */
import { PdfCheck } from "@/components/PdfCheck";
import { usePdfCheck } from "@/lib/client/use-pdf-check";

export function PdfCheckSection({ expectedFileHash }: { expectedFileHash: string | null }) {
  const pdf = usePdfCheck(expectedFileHash);
  return (
    <PdfCheck
      available={expectedFileHash !== null}
      checking={pdf.checking}
      fileName={pdf.fileName}
      result={pdf.result}
      onFileChange={pdf.onFileChange}
    />
  );
}
