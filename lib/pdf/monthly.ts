/**
 * Full monthly report PDF (SPEC 5.1, Tahap 6): A4, several pages, page numbers.
 * Built once at seal time and stored (CLAUDE.md rule 3). Display values only: nothing here
 * affects dataHash, which is computed before the PDF exists. fileHash and tx_hash are not
 * printed (SPEC 5.1). Standard PDF fonts only (WinAnsi), so text is made WinAnsi-safe.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { costBreakdown } from "@/lib/metrics/costs";
import { dateLabel, periodLabel } from "@/lib/seal/rules";
import { T } from "@/lib/text";

export interface ReportTransaction {
  trx_date: string;
  type: string;
  channel: string;
  /** Expense category of an 'out' row (hpp | biaya_tetap | biaya_lain); null otherwise. */
  category: string | null;
  item: string;
  quantity: number | null;
  amount: number;
  note: string | null;
  source: string;
}

export interface ReportTotals {
  totalIn: number;
  totalOut: number;
  totalPrive: number;
  netProfit: number;
  transactionCount: number;
}

/**
 * Business profile printed under the header (TASKS langkah B3). Only these fields exist here:
 * NIB, coordinates, and the description are never printed.
 */
export interface ReportBusinessProfile {
  businessType: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  phone: string | null;
  publicEmail: string | null;
  instagram: string | null;
  website: string | null;
}

export interface ReportChannel {
  channel: string;
  totalIn: number;
  totalOut: number;
  totalPrive: number;
  net: number;
}

export interface MonthlyReportInput {
  docId: string;
  businessName: string;
  /** YYYY-MM */
  period: string;
  coveredUntil: string | null;
  /** YYYY-MM-DD, Asia/Jakarta */
  sealDate: string;
  dataHash: string;
  verifyUrl: string;
  /** e.g. "Ethereum Sepolia (chain id 11155111)" */
  network: string;
  /** null in tx-data mode */
  contractAddress: string | null;
  /** Business profile at seal time; null or absent = no "Profil usaha" block. */
  profile?: ReportBusinessProfile | null;
  openingCash: number;
  closingCash: number;
  totals: ReportTotals;
  channels: ReportChannel[];
  /**
   * Confirmed transactions of the period: the same rows that were hashed (SealService.pdfDetails).
   * The cost analysis (SPEC 16.6) is computed from these rows with lib/metrics/costs.ts.
   */
  transactions: ReportTransaction[];
}

// ------------------------------------------------------------------ formatting helpers

/**
 * Lines of the "Profil usaha" block: the business name, then only the filled fields among type,
 * address, city/province, and contacts. Picks fields by name, so nothing else can slip in.
 */
export function profileLines(businessName: string, profile: ReportBusinessProfile | null | undefined): [string, string][] {
  if (!profile) return [];
  const p = T.profile;
  const filled = (v: string | null | undefined): v is string => typeof v === "string" && v.trim() !== "";
  const area = [profile.city, profile.province].filter(filled).join(", ");
  const lines: [string, string][] = [];
  if (filled(profile.businessType)) lines.push([p.businessType, p.businessTypes[profile.businessType] ?? profile.businessType]);
  if (filled(profile.address)) lines.push([p.addressShort, profile.address]);
  if (area) lines.push([T.verify.profileArea, area]);
  if (filled(profile.phone)) lines.push([T.verify.profilePhone, profile.phone]);
  if (filled(profile.publicEmail)) lines.push([T.verify.profileEmail, profile.publicEmail]);
  if (filled(profile.instagram)) lines.push([T.verify.profileInstagram, `@${profile.instagram}`]);
  if (filled(profile.website)) lines.push([T.verify.profileWebsite, profile.website]);
  if (lines.length === 0) return [];
  return [[T.verify.profileName, businessName], ...lines];
}

/** Standard PDF fonts only encode WinAnsi; other characters become "?". */
export function pdfSafe(text: string): string {
  return [...text.normalize("NFC")]
    .map((ch) => {
      const c = ch.codePointAt(0) ?? 0;
      return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) ? ch : "?";
    })
    .join("");
}

/** 1234567 -> "Rp1.234.567"; -500 -> "-Rp500". */
export function rupiah(value: number): string {
  const digits = Math.abs(Math.trunc(value)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${value < 0 ? "-" : ""}Rp${digits}`;
}

const TYPE_LABEL: Record<string, string> = { in: "Pemasukan", out: "Pengeluaran", prive: "Prive" };
const CHANNEL_LABEL: Record<string, string> = { cash: "Tunai", qris: "QRIS", transfer: "Transfer" };

function shortDate(date: string): string {
  const [, m, d] = date.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return `${Number(d)} ${months[Number(m) - 1] ?? ""}`;
}

/** Splits text into lines no wider than `width` (breaks long words too). */
export function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = pdfSafe(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let line = "";
  const fits = (s: string) => font.widthOfTextAtSize(s, size) <= width;
  for (let word of words) {
    while (!fits(word)) {
      // Break an over-long word at the widest prefix that fits.
      let cut = word.length - 1;
      while (cut > 1 && !fits(word.slice(0, cut))) cut--;
      if (line) {
        lines.push(line);
        line = "";
      }
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const candidate = line ? `${line} ${word}` : word;
    if (fits(candidate)) line = candidate;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// ------------------------------------------------------------------ page writer

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 48;
const HEADER_H = 46;
const FOOTER_H = 28;
const INK = rgb(0.1, 0.1, 0.12);
const MUTED = rgb(0.4, 0.4, 0.45);
const WARN = rgb(0.7, 0.1, 0.1);
const RULE = rgb(0.8, 0.8, 0.82);

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  mono: PDFFont;
}

class Writer {
  pages: PDFPage[] = [];
  page!: PDFPage;
  y = 0;
  readonly width = A4[0] - 2 * MARGIN;

  constructor(
    private readonly doc: PDFDocument,
    readonly f: Fonts,
    private readonly header: (page: PDFPage) => void,
  ) {
    this.newPage();
  }

  newPage(): void {
    this.page = this.doc.addPage(A4);
    this.pages.push(this.page);
    this.header(this.page);
    this.y = A4[1] - MARGIN - HEADER_H;
  }

  /** Starts a new page when fewer than `h` points remain above the footer. */
  ensure(h: number): void {
    if (this.y - h < MARGIN + FOOTER_H) this.newPage();
  }

  text(value: string, opts: { x?: number; size?: number; font?: PDFFont; color?: ReturnType<typeof rgb> } = {}): void {
    const size = opts.size ?? 10;
    this.page.drawText(pdfSafe(value), { x: MARGIN + (opts.x ?? 0), y: this.y - size, size, font: opts.font ?? this.f.regular, color: opts.color ?? INK });
  }

  /** Writes wrapped text and moves down. */
  paragraph(value: string, opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; width?: number; x?: number } = {}): void {
    const size = opts.size ?? 10;
    const lines = wrapText(value, opts.font ?? this.f.regular, size, opts.width ?? this.width);
    for (const line of lines) {
      this.ensure(size + 4);
      this.text(line, { ...opts, size });
      this.y -= size + 4;
    }
  }

  heading(value: string): void {
    this.ensure(40);
    this.y -= 8;
    this.text(value, { size: 13, font: this.f.bold });
    this.y -= 19;
  }

  rule(): void {
    this.page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: MARGIN + this.width, y: this.y }, thickness: 0.5, color: RULE });
  }

  gap(h = 6): void {
    this.y -= h;
  }
}

/** Right-aligned text inside a column ending at `right` (relative to the margin). */
function textRight(w: Writer, value: string, right: number, size: number, font?: PDFFont): void {
  const f = font ?? w.f.regular;
  const safe = pdfSafe(value);
  w.text(safe, { x: right - f.widthOfTextAtSize(safe, size), size, font: f });
}

interface Column {
  title: string;
  width: number;
  align?: "left" | "right";
}

/** Table with a header row repeated on each page; cells wrap. */
function table(w: Writer, columns: Column[], rows: string[][], size = 8.5): void {
  const lineH = size + 3;
  const drawHeader = () => {
    w.ensure(lineH * 2 + 4);
    let x = 0;
    for (const c of columns) {
      if (c.align === "right") textRight(w, c.title, x + c.width - 4, size, w.f.bold);
      else w.text(c.title, { x, size, font: w.f.bold });
      x += c.width;
    }
    w.y -= lineH + 2;
    w.rule();
    w.y -= 3;
  };
  drawHeader();
  for (const row of rows) {
    const cells = columns.map((c, i) => wrapText(row[i] ?? "", w.f.regular, size, c.width - 6));
    const height = Math.max(...cells.map((l) => l.length)) * lineH + 2;
    if (w.y - height < MARGIN + FOOTER_H) {
      w.newPage();
      drawHeader();
    }
    let x = 0;
    columns.forEach((c, i) => {
      (cells[i] ?? []).forEach((line, j) => {
        const saveY = w.y;
        w.y -= j * lineH;
        if (c.align === "right") textRight(w, line, x + c.width - 4, size);
        else w.text(line, { x, size });
        w.y = saveY;
      });
      x += c.width;
    });
    w.y -= height;
  }
}

// ------------------------------------------------------------------ report

export async function buildMonthlyReportPdf(input: MonthlyReportInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  // Fixed metadata (no "now"): the same input always gives the same content.
  const stamp = new Date(`${input.sealDate}T00:00:00Z`);
  doc.setTitle(pdfSafe(`Laporan ${input.docId}`));
  doc.setProducer("Tera");
  doc.setCreator("Tera");
  doc.setCreationDate(stamp);
  doc.setModificationDate(stamp);

  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
  const sample = input.transactions.some((t) => t.source === "sample");
  const label = periodLabel(input.period);

  const header = (page: PDFPage) => {
    const top = A4[1] - MARGIN;
    const name = wrapText(input.businessName, fonts.bold, 9, 300)[0] ?? "";
    page.drawText(pdfSafe(`Tera - Laporan Bulanan ${label}`), { x: MARGIN, y: top - 9, size: 9, font: fonts.bold, color: MUTED });
    page.drawText(pdfSafe(name), { x: MARGIN, y: top - 21, size: 9, font: fonts.regular, color: MUTED });
    const id = pdfSafe(input.docId);
    page.drawText(id, { x: A4[0] - MARGIN - fonts.bold.widthOfTextAtSize(id, 9), y: top - 9, size: 9, font: fonts.bold, color: MUTED });
    if (sample) {
      const s = "MENGANDUNG DATA CONTOH (DEMO)";
      page.drawText(s, { x: A4[0] - MARGIN - fonts.bold.widthOfTextAtSize(s, 9), y: top - 21, size: 9, font: fonts.bold, color: WARN });
    }
    page.drawLine({ start: { x: MARGIN, y: top - 30 }, end: { x: A4[0] - MARGIN, y: top - 30 }, thickness: 0.5, color: RULE });
  };
  const w = new Writer(doc, fonts, header);

  // Title block
  w.paragraph(input.businessName, { size: 16, font: fonts.bold });
  w.paragraph(`Laporan Bulanan ${label}`, { size: 12 });
  if (input.coveredUntil) w.paragraph(`Periode sampai tanggal ${dateLabel(input.coveredUntil)}`, { size: 10 });
  w.paragraph(`ID dokumen: ${input.docId}`, { size: 10 });
  w.paragraph(`Tanggal segel: ${dateLabel(input.sealDate)}`, { size: 10 });
  if (sample) {
    w.gap(4);
    w.paragraph("Mengandung data contoh (demo). Angka di laporan ini bukan data usaha nyata.", { size: 10, font: fonts.bold, color: WARN });
  }

  // Business profile (TASKS langkah B3): filled fields only; never NIB or coordinates.
  const profile = profileLines(input.businessName, input.profile);
  if (profile.length > 0) {
    w.heading("Profil usaha");
    for (const [k, v] of profile) {
      w.ensure(14);
      w.text(k, { size: 9.5, color: MUTED });
      w.paragraph(v, { size: 9.5, x: 130, width: w.width - 130 });
    }
    w.paragraph("Diisi oleh pemilik usaha. Profil tidak ikut dalam dataHash; isi yang tercetak di sini dibekukan oleh fileHash.", {
      size: 8.5,
      color: MUTED,
    });
  }

  // Summary
  w.heading("Ringkasan");
  const summary: [string, number][] = [
    ["Total pemasukan", input.totals.totalIn],
    ["Total pengeluaran", input.totals.totalOut],
    ["Laba bersih (pemasukan - pengeluaran)", input.totals.netProfit],
    ["Prive (pengambilan pribadi, bukan biaya usaha)", input.totals.totalPrive],
    ["Saldo kas awal bulan", input.openingCash],
    [input.coveredUntil ? "Saldo kas akhir (sampai tanggal cakupan)" : "Saldo kas akhir bulan", input.closingCash],
  ];
  for (const [k, v] of summary) {
    w.ensure(16);
    w.text(k, { size: 10 });
    textRight(w, rupiah(v), w.width, 10, fonts.bold);
    w.y -= 15;
  }
  w.paragraph(`Jumlah transaksi: ${input.totals.transactionCount}`, { size: 10 });
  w.paragraph("Prive mengurangi saldo kas, tetapi tidak dihitung sebagai biaya usaha dan tidak mengurangi laba bersih.", {
    size: 8.5,
    color: MUTED,
  });

  // Cost analysis (SPEC 16.6): one formula (costBreakdown) over the same rows as the hash.
  const costs = costBreakdown(input.transactions.map((t) => ({ type: t.type, amount: t.amount, status: "confirmed", category: t.category })));
  w.heading(`${T.costs.title} (${T.costs.estimate.toLowerCase()})`);
  const costLines: [string, number][] = [
    [T.costs.revenue, costs.revenue],
    [T.costs.cogs, costs.cogs],
    [T.costs.grossProfit, costs.grossProfit],
    [T.costs.fixedCost, costs.fixedCost],
    [T.costs.otherCost, costs.otherCost],
    [T.costs.netProfit, costs.netProfit],
  ];
  for (const [k, v] of costLines) {
    w.ensure(16);
    w.text(k, { size: 10 });
    textRight(w, rupiah(v), w.width, 10, fonts.bold);
    w.y -= 15;
  }
  w.ensure(16);
  w.text(`${T.costs.breakEven}`, { size: 10 });
  if (costs.breakEven !== null) {
    textRight(w, `${rupiah(costs.breakEven)} ${T.costs.perMonth}`, w.width, 10, fonts.bold);
    w.y -= 15;
  } else {
    textRight(w, "-", w.width, 10, fonts.bold);
    w.y -= 15;
    w.paragraph(T.costs.reasons[costs.breakEvenReason ?? ""] ?? "", { size: 9 });
  }
  if (costs.incomplete) {
    w.paragraph(T.costs.incomplete(costs.uncategorizedCount, rupiah(costs.uncategorized)), { size: 9, font: fonts.bold, color: WARN });
  }
  w.paragraph(T.costs.breakEvenNote, { size: 8.5, color: MUTED });

  // Channels
  w.heading("Ringkasan per saluran pembayaran");
  table(
    w,
    [
      { title: "Saluran", width: 100 },
      { title: "Pemasukan", width: 100, align: "right" },
      { title: "Pengeluaran", width: 100, align: "right" },
      { title: "Prive", width: 100, align: "right" },
      { title: "Arus bersih", width: w.width - 400, align: "right" },
    ],
    input.channels.map((c) => [CHANNEL_LABEL[c.channel] ?? c.channel, rupiah(c.totalIn), rupiah(c.totalOut), rupiah(c.totalPrive), rupiah(c.net)]),
    9,
  );

  // Daily totals
  w.heading("Total per hari");
  const days = new Map<string, { in: number; out: number; prive: number }>();
  for (const t of input.transactions) {
    const d = days.get(t.trx_date) ?? { in: 0, out: 0, prive: 0 };
    if (t.type === "in") d.in += t.amount;
    else if (t.type === "out") d.out += t.amount;
    else if (t.type === "prive") d.prive += t.amount;
    days.set(t.trx_date, d);
  }
  if (days.size === 0) {
    w.paragraph("Tidak ada transaksi pada periode ini.", { size: 10 });
  } else {
    table(
      w,
      [
        { title: "Tanggal", width: 100 },
        { title: "Pemasukan", width: 100, align: "right" },
        { title: "Pengeluaran", width: 100, align: "right" },
        { title: "Laba", width: 100, align: "right" },
        { title: "Prive", width: w.width - 400, align: "right" },
      ],
      [...days.entries()]
        .sort((a, b) => (a[0] < b[0] ? -1 : 1))
        .map(([date, d]) => [dateLabel(date), rupiah(d.in), rupiah(d.out), rupiah(d.in - d.out), rupiah(d.prive)]),
      9,
    );
  }

  // Transactions
  w.heading("Rincian transaksi (urut tanggal)");
  if (input.transactions.length === 0) {
    w.paragraph("Tidak ada transaksi pada periode ini.", { size: 10 });
  } else {
    const sorted = input.transactions.map((t, i) => ({ t, i })).sort((a, b) => (a.t.trx_date === b.t.trx_date ? a.i - b.i : a.t.trx_date < b.t.trx_date ? -1 : 1));
    table(
      w,
      [
        { title: "Tanggal", width: 48 },
        { title: "Jenis", width: 66 },
        { title: "Saluran", width: 52 },
        { title: "Kategori", width: 60 },
        { title: "Keterangan", width: w.width - 48 - 66 - 52 - 60 - 34 - 92 },
        { title: "Jml", width: 34, align: "right" },
        { title: "Nominal", width: 92, align: "right" },
      ],
      sorted.map(({ t }) => [
        shortDate(t.trx_date),
        TYPE_LABEL[t.type] ?? t.type,
        CHANNEL_LABEL[t.channel] ?? t.channel,
        t.type !== "out" ? "-" : t.category ? (T.categoriesShort[t.category] ?? t.category) : T.list.uncategorized,
        `${t.item}${t.note ? ` (${t.note})` : ""}${t.source === "sample" ? " [contoh]" : ""}`,
        t.quantity === null ? "-" : String(t.quantity),
        rupiah(t.amount),
      ]),
    );
  }

  // Verification block
  const QR_SIZE = 108;
  w.heading("Bukti segel");
  w.ensure(QR_SIZE + 90);
  const blockTop = w.y;
  const textWidth = w.width - QR_SIZE - 16;
  w.paragraph("dataHash (sidik jari data):", { size: 9, width: textWidth });
  w.paragraph(input.dataHash, { size: 8, font: fonts.mono, width: textWidth });
  w.paragraph(`Jaringan: ${input.network}`, { size: 9, width: textWidth });
  w.paragraph(`Alamat kontrak: ${input.contractAddress ?? "- (mode cadangan: hash di data transaksi)"}`, { size: 9, width: textWidth });
  w.paragraph("Verifikasi di:", { size: 9, width: textWidth });
  w.paragraph(input.verifyUrl, { size: 9, font: fonts.mono, width: textWidth });
  const qr = await QRCode.toBuffer(input.verifyUrl, { type: "png", margin: 1, width: 240, errorCorrectionLevel: "M" });
  const png = await doc.embedPng(qr);
  w.page.drawImage(png, { x: MARGIN + w.width - QR_SIZE, y: blockTop - QR_SIZE, width: QR_SIZE, height: QR_SIZE });
  w.y = Math.min(w.y, blockTop - QR_SIZE) - 10;
  w.paragraph(
    "Tera membuktikan dokumen dan data ini tidak berubah sejak disegel; bukan jaminan kebenaran data awal. Perubahan apa pun setelah segel terdeteksi saat verifikasi.",
    { size: 8.5, color: MUTED },
  );

  // Footer with page numbers
  const total = w.pages.length;
  w.pages.forEach((page, i) => {
    const footer = pdfSafe(`Halaman ${i + 1} dari ${total}`);
    page.drawText(footer, { x: A4[0] - MARGIN - fonts.regular.widthOfTextAtSize(footer, 8), y: MARGIN - 4, size: 8, font: fonts.regular, color: MUTED });
    page.drawText(pdfSafe(input.docId), { x: MARGIN, y: MARGIN - 4, size: 8, font: fonts.regular, color: MUTED });
  });

  return doc.save();
}
