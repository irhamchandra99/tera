/**
 * Basic report PDF for the seal flow (TASKS Tahap 3). The full content of SPEC 5.1 and 5.4
 * comes in Tahap 6. The PDF is built once at seal time and stored; it is never rebuilt
 * (CLAUDE.md rule 3). fileHash and tx_hash are not printed (SPEC 5.1).
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { dateLabel, periodLabel } from "@/lib/seal/rules";
import { TERA_LOGO_PNG_BASE64 } from "./logo-data";
import { buildMonthlyReportPdf, type ReportBusinessProfile, type ReportChannel, type ReportTransaction } from "./monthly";

/**
 * Extra data for the full monthly report (Tahap 6, SPEC 5.1). When present on a monthly
 * report, buildBasicReportPdf produces the full multi-page PDF; when absent it keeps the
 * basic one-page layout (annual reports, older callers).
 */
export interface MonthlyReportDetails {
  /** Business profile read at seal time (TASKS langkah B3); null or absent = no profile block. */
  profile?: ReportBusinessProfile | null;
  network: string;
  contractAddress: string | null;
  openingCash: number;
  closingCash: number;
  channels: ReportChannel[];
  transactions: ReportTransaction[];
}

export interface BasicReportInput {
  kind: "monthly" | "annual";
  docId: string;
  businessName: string;
  /** YYYY-MM or YYYY */
  period: string;
  coveredUntil: string | null;
  dataHash: string;
  /** YYYY-MM-DD (Asia/Jakarta) */
  sealDate: string;
  verifyUrl: string;
  sample: boolean;
  totals: { totalIn: number; totalOut: number; totalPrive: number; netProfit: number; transactionCount: number };
  /** Annual only: monthly reports covered. */
  months?: { period: string; docId: string; dataHash: string }[];
  /** Monthly only: full report content (Tahap 6). */
  details?: MonthlyReportDetails;
}

/** Standard PDF fonts only encode WinAnsi; other characters become "?". */
function pdfSafe(text: string): string {
  return [...text.normalize("NFC")]
    .map((ch) => {
      const c = ch.codePointAt(0) ?? 0;
      return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) ? ch : "?";
    })
    .join("");
}

export function formatRupiah(value: number): string {
  const abs = Math.abs(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${value < 0 ? "-" : ""}Rp${abs}`;
}

class Writer {
  y: number;
  constructor(
    readonly page: PDFPage,
    readonly font: PDFFont,
    readonly bold: PDFFont,
  ) {
    this.y = page.getHeight() - 56;
  }
  text(value: string, size = 11, isBold = false, x = 56, color = isBold ? rgb(0.082, 0.502, 0.239) : rgb(0.043, 0.122, 0.078)): void {
    this.page.drawText(pdfSafe(value), { x, y: this.y, size, font: isBold ? this.bold : this.font, color });
    this.y -= size + 7;
  }
  gap(h = 8): void {
    this.y -= h;
  }
}

export async function buildBasicReportPdf(input: BasicReportInput): Promise<Uint8Array> {
  if (input.kind === "monthly" && input.details) {
    return buildMonthlyReportPdf({
      docId: input.docId,
      businessName: input.businessName,
      period: input.period,
      coveredUntil: input.coveredUntil,
      sealDate: input.sealDate,
      dataHash: input.dataHash,
      verifyUrl: input.verifyUrl,
      totals: input.totals,
      ...input.details,
    });
  }
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(`Laporan ${input.docId}`));
  doc.setProducer("Tera");
  doc.setCreator("Tera");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]); // A4
  const w = new Writer(page, font, bold);
  // Tera theme: dark strip and logo in the free space above the first line (nothing moves down).
  page.drawRectangle({ x: 0, y: page.getHeight() - 7, width: page.getWidth(), height: 7, color: rgb(0.024, 0.129, 0.059) });
  const logo = await doc.embedPng(TERA_LOGO_PNG_BASE64);
  page.drawImage(logo, { x: 56, y: page.getHeight() - 36, width: (20 * logo.width) / logo.height, height: 20 });

  if (input.sample) w.text("DATA CONTOH", 12, true, 56, rgb(0.761, 0.255, 0.176));
  w.text(input.kind === "monthly" ? "Laporan Bulanan" : "Laporan Tahunan", 18, true);
  w.text(input.businessName, 13, true);
  w.text(input.kind === "monthly" ? `Periode: ${periodLabel(input.period)}` : `Tahun: ${input.period}`);
  if (input.coveredUntil) w.text(`Periode sampai tanggal ${dateLabel(input.coveredUntil)}`);
  w.text(`ID dokumen: ${input.docId}`);
  w.gap();

  w.text("Ringkasan", 13, true);
  w.text(`Total pemasukan: ${formatRupiah(input.totals.totalIn)}`);
  w.text(`Total pengeluaran: ${formatRupiah(input.totals.totalOut)}`);
  w.text(`Prive: ${formatRupiah(input.totals.totalPrive)}`);
  w.text(`Laba bersih: ${formatRupiah(input.totals.netProfit)}`);
  w.text(`Jumlah transaksi: ${input.totals.transactionCount}`);
  w.gap();

  if (input.months && input.months.length > 0) {
    w.text("Laporan bulanan yang dicakup", 13, true);
    for (const m of input.months) {
      w.text(`${periodLabel(m.period)}  ${m.docId}`, 9);
      w.text(`dataHash ${m.dataHash}`, 7);
    }
    w.gap();
  }

  w.text("Bukti segel", 13, true);
  w.text(`dataHash: ${input.dataHash}`, 8);
  w.text(`Tanggal segel: ${dateLabel(input.sealDate)}`);
  w.text(`Verifikasi di: ${input.verifyUrl}`, 9);

  const qr = await QRCode.toBuffer(input.verifyUrl, { type: "png", margin: 1, width: 240, errorCorrectionLevel: "M" });
  const png = await doc.embedPng(qr);
  const size = 110;
  page.drawImage(png, { x: 56, y: w.y - size, width: size, height: size });
  w.y -= size + 16;

  w.text("Tera membuktikan dokumen ini tidak berubah sejak disegel; bukan jaminan kebenaran data awal.", 8);

  return doc.save();
}
