import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildBasicReportPdf } from "./basic";
import { costBreakdown } from "@/lib/metrics/costs";
import { T } from "@/lib/text";
import { buildMonthlyReportPdf, profileLines, rupiah, type MonthlyReportInput, type ReportBusinessProfile, type ReportTransaction } from "./monthly";
import { extractPages } from "./testing/extract-text";

const DATA_HASH = "ab".repeat(32);

function tx(day: number, i: number, over: Partial<ReportTransaction> = {}): ReportTransaction {
  const row = {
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
  // Rules 4.0: every expense has a category unless the test sets one explicitly.
  return { ...row, category: "category" in over ? (over.category ?? null) : row.type === "out" ? "hpp" : null };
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
    // Summary + cost analysis + proof block: at most two pages (the B2 section added one block).
    expect(pages.length).toBeLessThanOrEqual(2);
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

  describe("logo Tera tertanam sekali dan dipakai di setiap halaman", () => {
    const cases: [string, ReportTransaction[]][] = [
      ["data contoh", Array.from({ length: 40 }, (_, i) => tx((i % 28) + 1, i, { source: "sample" }))],
      ["laporan kosong", []],
      ["300 transaksi", Array.from({ length: 300 }, (_, i) => tx((i % 31) + 1, i))],
    ];
    it.each(cases)("%s", async (_name, rows) => {
      const pdf = await buildMonthlyReportPdf(input(rows));
      expect(Buffer.from(pdf.slice(0, 5)).toString("latin1")).toBe("%PDF-");
      const doc = await PDFDocument.load(pdf);
      const logos = doc.context.enumerateIndirectObjects().filter(([, o]) => {
        if (!(o instanceof PDFRawStream)) return false;
        const get = (key: string) => o.dict.get(PDFName.of(key))?.toString();
        return get("Subtype") === "/Image" && get("Width") === "480" && get("Height") === "117" && o.dict.has(PDFName.of("SMask"));
      });
      expect(logos).toHaveLength(1);
      const logoRef = logos[0]?.[0].toString();
      for (const page of doc.getPages()) {
        const images = page.node.Resources()?.lookup(PDFName.of("XObject"), PDFDict);
        expect(images?.values().map(String)).toContain(logoRef);
      }
      expect(Buffer.from(await buildMonthlyReportPdf(input(rows))).equals(Buffer.from(pdf))).toBe(true);
    });
  });

  describe("analisis biaya (estimasi, SPEC 16.6)", () => {
    const rows = [
      tx(2, 1, { type: "in", amount: 10_000_000 }),
      tx(3, 3, { type: "out", category: "hpp", amount: 4_000_000, item: "Beli bahan kopi" }),
      tx(4, 6, { type: "out", category: "biaya_lain", amount: 1_000_000, item: "Ongkos kirim" }),
      tx(5, 9, { type: "out", category: "biaya_tetap", amount: 2_345_678, item: "Sewa kios" }),
      tx(6, 5, { type: "prive", amount: 300_000 }),
    ];

    it("angka HPP, laba kotor, dan BEP sama dengan lib/metrics/costs.ts; kolom kategori di rincian", async () => {
      const expected = costBreakdown(rows.map((r) => ({ ...r, status: "confirmed" })));
      expect(expected.breakEven).not.toBeNull();
      const text = flat(await extractPages(await buildMonthlyReportPdf(input(rows))));
      expect(text).toContain("Analisis biaya (estimasi)");
      for (const value of [expected.revenue, expected.cogs, expected.grossProfit, expected.fixedCost, expected.otherCost, expected.netProfit]) {
        expect(text).toContain(rupiah(value));
      }
      expect(text).toContain(`${rupiah(expected.breakEven as number)} per bulan`);
      expect(text).toContain(rupiah(4_691_356)); // BEP = ceil(2.345.678 / (1 - 0,5)) = 4.691.356
      expect(text).toContain(T.costs.breakEvenNote);
      expect(text).toContain("Kategori");
      for (const label of ["HPP", "Biaya lain", "Biaya tetap"]) expect(text).toContain(label);
      expect(text).not.toContain(T.costs.reasons.NO_REVENUE as string);
    });

    it("BEP null: tanda '-' dan alasan dalam Bahasa Indonesia", async () => {
      const noRevenue = flat(await extractPages(await buildMonthlyReportPdf(input([tx(3, 3, { type: "out", category: "biaya_tetap", amount: 500_000 })]))));
      expect(noRevenue).toContain(T.costs.reasons.NO_REVENUE as string);
      const noFixed = flat(await extractPages(await buildMonthlyReportPdf(input([tx(2, 1, { type: "in", amount: 900 }), tx(3, 3, { type: "out", category: "hpp", amount: 100 })]))));
      expect(noFixed).toContain(T.costs.reasons.NO_FIXED_COST as string);
      const tooHigh = flat(
        await extractPages(
          await buildMonthlyReportPdf(
            input([tx(2, 1, { type: "in", amount: 900 }), tx(3, 3, { type: "out", category: "hpp", amount: 900 }), tx(4, 6, { type: "out", category: "biaya_tetap", amount: 1 })]),
          ),
        ),
      );
      expect(tooHigh).toContain("BEP tidak bisa dihitung karena HPP dan biaya lain");
      const empty = flat(await extractPages(await buildMonthlyReportPdf(input([]))));
      expect(empty).toContain(T.costs.reasons.NO_REVENUE as string);
    });

    it("pengeluaran belum dikategorikan diberi peringatan dan label di rincian", async () => {
      const text = flat(await extractPages(await buildMonthlyReportPdf(input([...rows, tx(7, 12, { type: "out", category: null, amount: 70_000 })]))));
      expect(text).toContain("1 pengeluaran (Rp70.000) belum dikategorikan");
      expect(text).toMatch(/Belum\s+dikategorikan/); // wrapped inside the narrow Kategori column
    });

    it("byte PDF sama untuk input sama, berbeda bila kategori berubah", async () => {
      const a = await buildMonthlyReportPdf(input(rows));
      const b = await buildMonthlyReportPdf(input(rows.map((r) => ({ ...r }))));
      expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
      const changed = await buildMonthlyReportPdf(input(rows.map((r) => (r.category === "biaya_lain" ? { ...r, category: "hpp" } : r))));
      expect(Buffer.from(changed).equals(Buffer.from(a))).toBe(false);
    });
  });
});

describe("blok Profil usaha (langkah B3)", () => {
  const rows = [tx(2, 1, { type: "in", amount: 500_000 }), tx(3, 3, { type: "out", amount: 100_000 })];
  const profile: ReportBusinessProfile = {
    businessType: "kuliner",
    address: "Jl. Contoh Senja No. 12, Gondokusuman",
    city: "Yogyakarta",
    province: "DI Yogyakarta",
    phone: "+620000000000",
    publicEmail: "kedai-senja@example.com",
    instagram: "kedaisenja.contoh",
    website: "https://example.com/kedai-senja",
  };
  // Extra keys a caller might pass by mistake: they must never be printed.
  const withSecrets = { ...profile, nib: "0000000000123", latitude: -7.7956, longitude: 110.3695, description: "Deskripsi rahasia" } as ReportBusinessProfile;

  it("memuat nama, jenis, alamat, kota, dan kontak; tanpa NIB, koordinat, dan deskripsi", async () => {
    const text = flat(await extractPages(await buildMonthlyReportPdf(input(rows, { profile: withSecrets }))));
    expect(text).toContain("Profil usaha");
    for (const s of ["Kuliner", "Jl. Contoh Senja No. 12, Gondokusuman", "Yogyakarta, DI Yogyakarta", "+620000000000", "kedai-senja@example.com", "@kedaisenja.contoh", "https://example.com/kedai-senja"]) {
      expect(text).toContain(s);
    }
    for (const s of ["0000000000123", "NIB", "-7.7956", "110.3695", "Deskripsi rahasia"]) expect(text).not.toContain(s);
  });

  it("hanya isian yang terisi; profil kosong atau tidak ada = tanpa blok", async () => {
    expect(profileLines("Warung", { ...profile, address: null, phone: "  ", publicEmail: null, instagram: null, website: null }).map(([k]) => k)).toEqual([
      T.verify.profileName,
      T.profile.businessType,
      T.verify.profileArea,
    ]);
    const empty: ReportBusinessProfile = { businessType: null, address: null, city: null, province: null, phone: null, publicEmail: null, instagram: null, website: null };
    expect(profileLines("Warung", empty)).toEqual([]);
    expect(profileLines("Warung", null)).toEqual([]);
    for (const p of [empty, null, undefined]) {
      const text = flat(await extractPages(await buildMonthlyReportPdf(input(rows, { profile: p }))));
      expect(text).not.toContain("Profil usaha");
    }
  });

  it("lewat buildBasicReportPdf (jalur segel): details.profile ikut tercetak", async () => {
    const i = input(rows);
    const bytes = await buildBasicReportPdf({
      kind: "monthly",
      docId: i.docId,
      businessName: i.businessName,
      period: i.period,
      coveredUntil: null,
      dataHash: DATA_HASH,
      sealDate: i.sealDate,
      verifyUrl: i.verifyUrl,
      sample: false,
      totals: i.totals,
      details: { profile: withSecrets, network: i.network, contractAddress: i.contractAddress, openingCash: i.openingCash, closingCash: i.closingCash, channels: i.channels, transactions: rows },
    });
    const text = flat(await extractPages(bytes));
    expect(text).toContain("Profil usaha");
    expect(text).not.toContain("0000000000123");
  });

  it("profil mengubah byte PDF (fileHash), bukan dataHash yang tercetak", async () => {
    const a = await buildMonthlyReportPdf(input(rows));
    const b = await buildMonthlyReportPdf(input(rows, { profile }));
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
    expect(flat(await extractPages(b))).toContain(DATA_HASH);
  });
});
