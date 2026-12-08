import { describe, expect, it } from "vitest";
import { breakEvenChart, breakEvenPosition, costComposition, monthlyCashBalances } from "./charts";
import { costBreakdown, type CostRow } from "./costs";

const inn = (amount: number): CostRow => ({ type: "in", amount, status: "confirmed", category: null });
const out = (amount: number, category: string | null): CostRow => ({ type: "out", amount, status: "confirmed", category });
const row = (trx_date: string, type: string, amount: number, status = "confirmed") => ({ trx_date, type, amount, status });

describe("monthlyCashBalances (saldo kas akhir tiap bulan, SPEC 16.2)", () => {
  it("saldo awal usaha + akumulasi pemasukan - pengeluaran - prive; bulan kosong membawa saldo sebelumnya", () => {
    const rows = [
      row("2026-01-05", "in", 500_000),
      row("2026-01-20", "out", 200_000),
      row("2026-03-02", "prive", 100_000),
      row("2026-03-03", "in", 999, "draft"),
    ];
    expect(monthlyCashBalances(1_000_000, rows, "2026-04", "2026-12-08", 4)).toEqual([
      { period: "2026-01", closing: 1_300_000, untilToday: false },
      { period: "2026-02", closing: 1_300_000, untilToday: false }, // bulan kosong
      { period: "2026-03", closing: 1_200_000, untilToday: false },
      { period: "2026-04", closing: 1_200_000, untilToday: false },
    ]);
  });

  it("transaksi sebelum jendela 12 bulan tetap terhitung; selalu 12 titik secara bawaan", () => {
    const r = monthlyCashBalances(0, [row("2024-06-01", "in", 70_000)], "2026-12", "2026-12-31");
    expect(r).toHaveLength(12);
    expect(r[0]).toEqual({ period: "2026-01", closing: 70_000, untilToday: false });
  });

  it("saldo boleh negatif", () => {
    const r = monthlyCashBalances(100_000, [row("2026-02-10", "out", 250_000)], "2026-02", "2026-03-01", 2);
    expect(r.map((m) => m.closing)).toEqual([100_000, -150_000]);
  });

  it("bulan berjalan dihitung sampai hari ini; bulan depan null", () => {
    const rows = [row("2026-12-03", "in", 10_000), row("2026-12-20", "in", 99_000)];
    const r = monthlyCashBalances(0, rows, "2027-01", "2026-12-08", 2);
    expect(r).toEqual([
      { period: "2026-12", closing: 10_000, untilToday: true },
      { period: "2027-01", closing: null, untilToday: false },
    ]);
  });

  it("tanpa transaksi sama sekali: saldo awal di setiap bulan", () => {
    expect(monthlyCashBalances(5_000, [], "2026-02", "2026-12-08", 2).map((m) => m.closing)).toEqual([5_000, 5_000]);
  });
});

describe("costComposition (komposisi pengeluaran per kategori)", () => {
  it("nominal dan persen per mil dari semua pengeluaran", () => {
    const c = costComposition(costBreakdown([inn(9_000_000), out(600_000, "hpp"), out(300_000, "biaya_tetap"), out(100_000, "biaya_lain")]));
    expect(c).toEqual({
      total: 1_000_000,
      items: [
        { key: "hpp", amount: 600_000, permille: 600 },
        { key: "biaya_tetap", amount: 300_000, permille: 300 },
        { key: "biaya_lain", amount: 100_000, permille: 100 },
      ],
    });
  });

  it("bulan tanpa pengeluaran: tiga kategori nol, persen null", () => {
    const c = costComposition(costBreakdown([]));
    expect(c.total).toBe(0);
    expect(c.items.map((i) => [i.key, i.amount, i.permille])).toEqual([
      ["hpp", 0, null],
      ["biaya_tetap", 0, null],
      ["biaya_lain", 0, null],
    ]);
  });

  it("baris belum dikategorikan tampil sebagai butir keempat dan ikut dalam total", () => {
    const c = costComposition(costBreakdown([out(1, "hpp"), out(2, null)]));
    expect(c.total).toBe(3);
    expect(c.items.at(-1)).toEqual({ key: "uncategorized", amount: 2, permille: 667 });
    expect(c.items[0]?.permille).toBe(333);
  });
});

describe("breakEvenPosition (omzet terhadap BEP)", () => {
  const base = [out(4_000_000, "hpp"), out(1_000_000, "biaya_lain"), out(2_000_000, "biaya_tetap")];

  it("di atas, di bawah, dan tepat di BEP, dengan selisih rupiah dan persen", () => {
    // BEP = 2.000.000 / (1 - 0,5) = 4.000.000
    expect(breakEvenPosition(costBreakdown([inn(10_000_000), ...base]))).toEqual({ status: "above", diff: 6_000_000, percentX10: 1500, label: "+150,0%" });
    // revenue 6.000.000, v = 5/6, BEP = 2.000.000 x 6 / 1 = 12.000.000
    expect(breakEvenPosition(costBreakdown([inn(6_000_000), ...base]))).toEqual({ status: "below", diff: -6_000_000, percentX10: -500, label: "-50,0%" });
    expect(breakEvenPosition(costBreakdown([inn(4_000_000), out(2_000_000, "biaya_tetap")]))).toMatchObject({ status: "above" });
    // revenue 4, fixed 2, variable 2: BEP = ceil(2 x 4 / 2) = 4 = revenue
    expect(breakEvenPosition(costBreakdown([inn(4), out(2, "biaya_tetap"), out(2, "hpp")]))).toEqual({ status: "equal", diff: 0, percentX10: 0, label: "+0,0%" });
  });

  it("BEP null: posisi null", () => {
    expect(breakEvenPosition(costBreakdown([]))).toBeNull();
    expect(breakEvenPosition(costBreakdown([inn(100), out(50, "hpp")]))).toBeNull();
  });
});

describe("breakEvenChart (titik grafik BEP)", () => {
  it("sumbu x sampai 1,5 x nilai terbesar; garis omzet, garis total biaya, titik temu, omzet bulan ini", () => {
    const c = costBreakdown([inn(10_000_000), out(4_000_000, "hpp"), out(1_000_000, "biaya_lain"), out(2_000_000, "biaya_tetap")]);
    expect(breakEvenChart(c)).toEqual({
      xMax: 15_000_000,
      yMax: 15_000_000,
      revenueLine: [
        { x: 0, y: 0 },
        { x: 15_000_000, y: 15_000_000 },
      ],
      costLine: [
        { x: 0, y: 2_000_000 },
        { x: 15_000_000, y: 9_500_000 }, // 2.000.000 + 0,5 x 15.000.000
      ],
      breakEven: { x: 4_000_000, y: 4_000_000 },
      current: { x: 10_000_000, revenueY: 10_000_000, costY: 7_000_000 },
    });
  });

  it("omzet di bawah BEP: skala mengikuti BEP; garis biaya bisa di atas garis omzet di ujung", () => {
    const c = costBreakdown([inn(1_000), out(900, "hpp"), out(50, "biaya_tetap")]); // v = 0,9, BEP = 500
    const chart = breakEvenChart(c)!;
    expect(chart.xMax).toBe(1_500); // 1,5 x omzet (omzet > BEP)
    const below = breakEvenChart(costBreakdown([inn(100), out(50, "hpp"), out(100, "biaya_tetap")]))!; // BEP = 200
    expect(below.xMax).toBe(300);
    expect(below.breakEven).toEqual({ x: 200, y: 200 });
    expect(below.current).toEqual({ x: 100, revenueY: 100, costY: 150 });
    expect(below.yMax).toBeGreaterThanOrEqual(below.costLine[1].y);
    // At the BEP the cost line meets the revenue line (within the rounding of the BEP itself).
    expect(Math.abs(below.costLine[0].y + (50 * 200) / 100 - 200)).toBeLessThanOrEqual(1);
  });

  it("xMax dibulatkan ke atas untuk nilai ganjil", () => {
    expect(breakEvenChart(costBreakdown([inn(3), out(1, "biaya_tetap")]))?.xMax).toBe(5); // ceil(4,5)
  });

  it("BEP null (tanpa omzet, tanpa biaya tetap, v >= 1): tidak ada grafik", () => {
    expect(breakEvenChart(costBreakdown([out(1, "biaya_tetap")]))).toBeNull();
    expect(breakEvenChart(costBreakdown([inn(10), out(5, "hpp")]))).toBeNull();
    expect(breakEvenChart(costBreakdown([inn(10), out(10, "hpp"), out(1, "biaya_tetap")]))).toBeNull();
  });

  it("baris belum dikategorikan tidak menggeser garis biaya (sama seperti BEP)", () => {
    const rows = [inn(10_000_000), out(4_000_000, "hpp"), out(2_000_000, "biaya_tetap")];
    expect(breakEvenChart(costBreakdown([...rows, out(500_000, null)]))).toEqual(breakEvenChart(costBreakdown(rows)));
  });
});
