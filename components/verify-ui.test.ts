/** Tes render halaman verifikasi publik (Fase 5.5): status, hash lengkap di DOM, dan hasil cek PDF. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { T } from "@/lib/text";
import type { PublicAnswer } from "@/lib/verify/server";
import { PdfCheck, type PdfCheckProps } from "./PdfCheck";
import { VerifyResult } from "./VerifyResult";

const DATA = "386b5d6832072bc26ae373a90e308b99d23a5fd1aa164a96f49bfaf9c97e6d95";
const FILE = "162920ebec819b685c528425a3a866317ea65d30f262fdae1a6c4494044ccc65";
const OTHER = "9e04c1a7b2d35f86e0a4c3b17d92f5e6a1c08b4d73e2f9a65b1d0c84e7f3a296";
const TX = `0x${"f1".repeat(32)}`;

const sealed: PublicAnswer = {
  status: "match",
  docId: "TERA-QMZ6W6B6",
  kind: "monthly",
  periodLabel: "Februari 2026",
  coveredUntilLabel: null,
  sealedAt: "2026-12-08T12:16:14Z",
  dataHash: DATA,
  fileHash: FILE,
  txHash: TX,
  etherscanUrl: `https://sepolia.etherscan.io/tx/${TX}`,
  contractAddress: "0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C",
  sealMode: "contract",
  onChain: { dataHash: DATA, fileHash: FILE, sealedAt: "2026-12-08T12:16:12Z" },
};

const result = (answer: PublicAnswer) => renderToStaticMarkup(createElement(VerifyResult, { answer }));
const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);
/** Isi teks satu <dd>, seperti yang dibaca dari DOM. */
const textOf = (html: string, id: string) => {
  const m = new RegExp(`data-testid="${id}">(.*?)</dd>`).exec(html);
  return m?.[1]?.replace(/<[^>]+>/g, "");
};
const pdf = (over: Partial<PdfCheckProps> = {}) =>
  renderToStaticMarkup(createElement(PdfCheck, { available: true, checking: false, fileName: null, result: null, onFileChange: () => {}, ...over }));

describe("VerifyResult", () => {
  it("setiap status punya judul dan penjelasan; tanpa dokumen tidak ada detail", () => {
    for (const status of ["not-found", "unavailable", "rate-limited", "pending", "mismatch", "match"] as const) {
      const html = result({ status } as PublicAnswer);
      expect(html).toContain(`data-status="${status}"`);
      expect(html).toContain(`data-testid="verify-status">${T.verify.statuses[status]}<`);
      expect(html).toContain(`data-testid="verify-explain">${T.verify.explain[status]}<`);
      expect(has(html, "verify-doc-id")).toBe(false);
      expect(has(html, "verify-on-chain")).toBe(false);
    }
  });

  it("hash terpotong secara visual, tetapi nilai lengkapnya ada di DOM", () => {
    const html = result(sealed);
    expect(textOf(html, "verify-data-hash")).toBe(DATA);
    expect(textOf(html, "verify-file-hash")).toBe(FILE);
    expect(textOf(html, "verify-chain-data-hash")).toBe(DATA);
    expect(textOf(html, "verify-chain-file-hash")).toBe(FILE);
    expect(textOf(html, "verify-tx")).toBe(TX);
    expect(textOf(html, "verify-contract")).toBe("0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C");
    expect(html).toContain(`aria-label="${T.verify.copy(T.verify.dataHash)}"`);
    expect(html).not.toContain("is-different");
  });

  it("hash yang berbeda ditampilkan penuh dan ditandai di kedua kartu", () => {
    const html = result({ ...sealed, status: "mismatch", onChain: { dataHash: OTHER, fileHash: FILE, sealedAt: null } });
    expect(html.match(/hash-row is-different/g)).toHaveLength(2);
    expect(html).toContain(`title="${OTHER}">${OTHER}</code>`);
    expect(textOf(html, "verify-chain-sealed-at")).toBe("-");
  });

  it("blockchain tanpa catatan; laporan tahunan menampilkan batas periode", () => {
    const html = result({ ...sealed, status: "mismatch", onChain: null, kind: "annual", coveredUntilLabel: "30 November 2026" });
    expect(has(html, "verify-on-chain-none")).toBe(true);
    expect(html).toContain(T.verify.coveredUntil("30 November 2026"));
  });
});

describe("PdfCheck", () => {
  it("awal: satu input file asli dengan label", () => {
    const html = pdf();
    expect(html.match(/type="file"/g)).toHaveLength(1);
    expect(html).toContain('id="pdf-file"');
    expect(html).toContain(T.verify.pdfChoose);
    expect(has(html, "pdf-file-name")).toBe(false);
  });

  it("cocok, tidak cocok, dan file tidak sah", () => {
    const ok = pdf({ fileName: "a.pdf", result: { kind: "match", computed: FILE } });
    expect(has(ok, "pdf-result-match")).toBe(true);
    expect(ok).toContain(`title="${FILE}"`);
    expect(ok).toContain(T.verify.pdfAgain);
    expect(has(ok, "pdf-input")).toBe(true);
    const bad = pdf({ fileName: "a.pdf", result: { kind: "mismatch", computed: OTHER } });
    expect(has(bad, "pdf-result-mismatch")).toBe(true);
    expect(bad).toContain(`${OTHER}</code>`);
    const invalid = pdf({ fileName: "a.txt", result: { kind: "invalid", reason: "not-pdf" } });
    expect(invalid).toContain(T.verify.pdfNotPdf);
    expect(has(invalid, "pdf-computed")).toBe(false);
    expect(has(pdf({ available: false }), "pdf-unavailable")).toBe(true);
  });
});
