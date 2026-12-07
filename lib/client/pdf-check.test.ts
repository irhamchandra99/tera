/**
 * Browser-side PDF check with a sample PDF built by lib/pdf/basic.ts. Uses Web Crypto through
 * lib/hash (the same code path as the browser).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { sha256Bytes } from "@/lib/hash";
import { buildBasicReportPdf } from "@/lib/pdf/basic";
import { checkPdfBytes, checkPdfFile } from "./pdf-check";

let pdf: Uint8Array;
let expected: string;

beforeAll(async () => {
  pdf = await buildBasicReportPdf({
    kind: "monthly",
    docId: "TERA-PDFCHK01",
    businessName: "Usaha Contoh",
    period: "2026-01",
    coveredUntil: null,
    dataHash: "a".repeat(64),
    sealDate: "2026-02-01",
    verifyUrl: "http://localhost:3000/v/TERA-PDFCHK01",
    sample: true,
    totals: { totalIn: 1, totalOut: 0, totalPrive: 0, netProfit: 1, transactionCount: 1 },
  });
  expected = await sha256Bytes(pdf);
});

describe("cek PDF di browser", () => {
  it("PDF asli: cocok", async () => {
    expect(await checkPdfBytes(pdf, expected)).toEqual({ kind: "match", computed: expected });
    const file = new File([pdf.slice()], "laporan.pdf", { type: "application/pdf" });
    expect(await checkPdfFile(file, expected)).toEqual({ kind: "match", computed: expected });
  });

  it("satu byte diubah: berbeda", async () => {
    const changed = pdf.slice();
    changed[changed.length - 10] = (changed[changed.length - 10] ?? 0) ^ 1;
    const out = await checkPdfBytes(changed, expected);
    expect(out.kind).toBe("mismatch");
  });

  it("bukan PDF, terlalu besar, atau hash pembanding tidak ada", async () => {
    expect(await checkPdfBytes(new TextEncoder().encode("halo"), expected)).toEqual({ kind: "invalid", reason: "not-pdf" });
    expect(await checkPdfBytes(pdf, null)).toEqual({ kind: "invalid", reason: "no-expected" });
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "besar.pdf");
    expect(await checkPdfFile(big, expected)).toEqual({ kind: "invalid", reason: "too-large" });
  });
});
