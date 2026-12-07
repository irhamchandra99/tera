import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildBasicReportPdf } from "./basic";
import { buildMonthlyReportPdf, rupiah, type MonthlyReportInput, type ReportTransaction } from "./monthly";
import { extractPages } from "./testing/extract-text";

const DATA_HASH = "ab".repeat(32);

function tx(day: number, i: number, over: Partial<ReportTransaction> = {}): ReportTransaction {
  return {
    trx_date: `2026-01-${String(day).padStart(2, "0")}`,
    type: i % 3 === 0 ? "out" : i % 5 === 0 ? "prive" : "in",
    channel: ["cash", "qris", "transfer"][i % 3] as string,
    item: `Barang ${i}`,
    quantity: i % 4 === 0 ? null : (i % 7) + 1,
    amount: 10_000 + i * 1_000,
    note: null,
    source: "manual",
    ...over,
  };
}

function input(transactions: ReportTransaction[], over: Partial<MonthlyReportInput> = {}): MonthlyReportInput {
  const totalIn = transactions.filter((t) => t.type === "in").reduce((s, t) => s + t.amount, 0);
  const totalOut = transactions.filter((t) => t.type === "out").reduce((s, t) => s + t.amount, 0);
  const totalPrive = transactions.filter((t) => t.type === "prive").reduce((s, t) => s + t.amount, 0);
  return {
    docId: "TERA-PDF0TEST",
    businessName: "Warung Senja",
    period: "2026-01",
    coveredUntil: null,
    sealDate: "2026-02-01",
    dataHash: DATA_HASH,
    verifyUrl: "https://tera.example/v/TERA-PDF0TEST",
    network: "Ethereum Sepolia (chain id 11155111)",
    contractAddress: "0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C",
    openingCash: 1_500_000,
    closingCash: 1_500_000 + totalIn - totalOut - totalPrive,
    totals: { totalIn, totalOut, totalPrive, netProfit: totalIn - totalOut, transactionCount: transactions.length },
    channels: ["cash", "qris", "transfer"].map((channel) => ({ channel, totalIn: 0, totalOut: 0, totalPrive: 0, net: 0 })),
    transactions,
    ...over,
  };
}

const flat = (pages: string[][]) => pages.flat().join("\n");

describe("PDF laporan bulanan lengkap", () => {
  it("teks memuat docId, angka ringkasan berformat Indonesia, hash, jaringan, kontrak, dan catatan jujur", async () => {
    const rows = [tx(2, 1, { type: "in", amount: 1_234_567 }), tx(3, 3, { type: "out", amount: 250_000 }), tx(4, 5, { type: "prive", amount: 100_000 })];
    const pages = await extractPages(await buildMonthlyReportPdf(input(rows)));
    const text = flat(pages);
    expect(text).toContain("TERA-PDF0TEST");
    expect(text).toContain("Laporan Bulanan Januari 2026");
    expect(text).toContain("Rp1.234.567");
    expect(text).toContain(rupiah(1_234_567 - 250_000)); // laba bersih
    expect(text).toContain("Rp100.000");
    expect(text).toContain("Prive (pengambilan pribadi, bukan biaya usaha)");
    expect(text).toContain("Rp1.500.000"); // saldo awal
    expect(text).toContain(rupiah(1_500_000 + 1_234_567 - 250_000 - 100_000)); // saldo akhir
    expect(text).toContain(DATA_HASH);
    expect(text).toContain("Ethereum Sepolia (chain id 11155111)");
    expect(text).toContain("0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C");
    expect(text).toContain("https://tera.example/v/TERA-PDF0TEST");
    expect(text).toMatch(/tidak berubah sejak disegel; bukan jaminan kebenaran data awal/);
    expect(text).toContain("Ringkasan per saluran pembayaran");
    expect(text).toMatch(/Halaman 1 dari [0-9]+/);
    expect(text).not.toMatch(/DATA CONTOH/);
  });

  it("300 transaksi: pindah halaman otomatis, nomor halaman benar, semua baris tercetak", async () => {
    const rows = Array.from({ length: 300 }, (_, i) => tx((i % 31) + 1, i));
    const pdf = await buildMonthlyReportPdf(input(rows));
    const pages = await extractPages(pdf);
    expect(pages.length).toBeGreaterThan(5);
    pages.forEach((p, i) => {
      expect(p).toContain(`Halaman ${i + 1} dari ${pages.length}`);
      expect(p).toContain("TERA-PDF0TEST");
    });
    const text = flat(pages);
    for (let i = 0; i < 300; i++) expect(text).toContain(`Barang ${i}`);
    // Table header repeats on continuation pages.
    expect(pages.filter((p) => p.includes("Keterangan")).length).toBeGreaterThan(3);
    const doc = await PDFDocument.load(pdf);
    for (const page of doc.getPages()) expect(page.getSize()).toEqual({ width: 595.28, height: 841.89 });
  });

  it("nama usaha dan keterangan panjang dibungkus, tidak ada baris yang melewati halaman", async () => {
    const longName = "Usaha Kerajinan Tangan dan Kedai Kopi Bersama Warga Kampung Senja Indah Sejahtera ".repeat(3).trim();
    const longItem = "Pembelian bahan baku ".repeat(15) + "Sangatpanjangsekalitanpaspasi".repeat(6);
    const pdf = await buildMonthlyReportPdf(input([tx(5, 1, { item: longItem, note: "catatan ".repeat(20).trim() })], { businessName: longName }));
    const pages = await extractPages(pdf);
    const text = flat(pages);
    expect(text).toContain("Usaha Kerajinan Tangan");
    expect(text).toContain("Sangatpanjang");
    // Every drawn line stays within the page width: wrapped lines are short.
    for (const line of pages.flat()) expect(line.length).toBeLessThan(140);
  });

  it("bulan kosong: ringkasan nol dan keterangan tidak ada transaksi", async () => {
    const pages = await extractPages(await buildMonthlyReportPdf(input([])));
    const text = flat(pages);
    expect(text).toContain("Tidak ada transaksi pada periode ini.");
    expect(text).toContain("Rp0");
    expect(pages).toHaveLength(1);
  });

  it("data campuran sample: label di setiap halaman dan baris contoh ditandai", async () => {
    const rows = Array.from({ length: 120 }, (_, i) => tx((i % 28) + 1, i, { source: i % 2 ? "sample" : "manual" }));
    const pages = await extractPages(await buildMonthlyReportPdf(input(rows)));
    for (const p of pages) expect(p).toContain("MENGANDUNG DATA CONTOH (DEMO)");
    expect(flat(pages)).toContain("Mengandung data contoh (demo).");
    expect(flat(pages)).toContain("[contoh]");
  });

  it("periode sampai tanggal dan mode tx-data", async () => {
    const text = flat(await extractPages(await buildMonthlyReportPdf(input([tx(3, 1)], { coveredUntil: "2026-01-07", contractAddress: null }))));
    expect(text).toContain("Periode sampai tanggal 7 Januari 2026");
    expect(text).toContain("mode cadangan");
  });

  it("input sama menghasilkan PDF yang sama persis", async () => {
    const rows = Array.from({ length: 40 }, (_, i) => tx((i % 20) + 1, i));
    const a = await buildMonthlyReportPdf(input(rows));
    const b = await buildMonthlyReportPdf(input(rows));
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it("buildBasicReportPdf: dengan details memakai laporan lengkap, tanpa details tetap versi dasar", async () => {
    const base = {
      kind: "monthly" as const,
      docId: "TERA-PDF0TEST",
      businessName: "Warung",
      period: "2026-01",
      coveredUntil: null,
      dataHash: DATA_HASH,
      sealDate: "2026-02-01",
      verifyUrl: "https://tera.example/v/TERA-PDF0TEST",
      sample: false,
      totals: { totalIn: 0, totalOut: 0, totalPrive: 0, netProfit: 0, transactionCount: 0 },
    };
    const full = flat(await extractPages(await buildBasicReportPdf({ ...base, details: { ...input([]), channels: [], transactions: [] } })));
    const basic = flat(await extractPages(await buildBasicReportPdf(base)));
    expect(full).toContain("Rincian transaksi (urut tanggal)");
    expect(basic).not.toContain("Rincian transaksi (urut tanggal)");
    expect(basic).toContain("TERA-PDF0TEST");
  });
});
