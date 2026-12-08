import { describe, expect, it } from "vitest";
import { costBreakdown, type CostRow } from "./costs";

const inn = (amount: number): CostRow => ({ type: "in", amount, status: "confirmed", category: null });
const out = (amount: number, category: string | null): CostRow => ({ type: "out", amount, status: "confirmed", category });

describe("costBreakdown (SPEC 16.6, estimasi)", () => {
  it("HPP, laba kotor, laba bersih, rasio biaya variabel, dan BEP pas", () => {
    const r = costBreakdown([
      inn(10_000_000),
      out(4_000_000, "hpp"),
      out(1_000_000, "biaya_lain"),
      out(2_000_000, "biaya_tetap"),
      { type: "prive", amount: 750_000, status: "confirmed", category: null },
      { type: "in", amount: 99_999, status: "draft", category: null },
    ]);
    expect(r).toEqual({
      revenue: 10_000_000,
      cogs: 4_000_000,
      grossProfit: 6_000_000,
      fixedCost: 2_000_000,
      otherCost: 1_000_000,
      uncategorized: 0,
      uncategorizedCount: 0,
      netProfit: 3_000_000, // prive tidak mengurangi laba (BR-10)
      variableCostPermille: 500,
      breakEven: 4_000_000, // 2.000.000 / (1 - 0,5)
      breakEvenReason: null,
      incomplete: false,
      estimate: true,
    });
  });

  it("BEP dibulatkan ke atas ke rupiah utuh", () => {
    // fixed 1, revenue 3, variable 1: 1 * 3 / 2 = 1,5 -> 2
    const r = costBreakdown([inn(3), out(1, "hpp"), out(1, "biaya_tetap")]);
    expect(r.breakEven).toBe(2);
    expect(r.variableCostPermille).toBe(333);
    // exact division stays exact: 1.000.000 * 1.200.000 / 900.000 = 1.333.333,3... -> 1.333.334
    expect(costBreakdown([inn(1_200_000), out(300_000, "hpp"), out(1_000_000, "biaya_tetap")]).breakEven).toBe(1_333_334);
  });

  it("rasio per mil dibulatkan setengah menjauhi nol", () => {
    expect(costBreakdown([inn(2_000), out(1, "hpp")]).variableCostPermille).toBe(1); // 0,5 -> 1
    expect(costBreakdown([inn(3_000), out(1, "hpp")]).variableCostPermille).toBe(0); // 0,33 -> 0
    expect(costBreakdown([inn(8), out(1, "biaya_lain")]).variableCostPermille).toBe(125);
  });

  it("omzet nol: BEP null dengan NO_REVENUE, rasio null", () => {
    const r = costBreakdown([out(500_000, "biaya_tetap"), out(100_000, "hpp")]);
    expect(r).toMatchObject({ revenue: 0, breakEven: null, breakEvenReason: "NO_REVENUE", variableCostPermille: null, grossProfit: -100_000, netProfit: -600_000 });
    expect(costBreakdown([]).breakEvenReason).toBe("NO_REVENUE");
  });

  it("biaya tetap nol: BEP null dengan NO_FIXED_COST", () => {
    const r = costBreakdown([inn(1_000_000), out(400_000, "hpp")]);
    expect(r).toMatchObject({ breakEven: null, breakEvenReason: "NO_FIXED_COST", variableCostPermille: 400 });
  });

  it("v = 1 dan v > 1: BEP null dengan VARIABLE_COST_TOO_HIGH", () => {
    const equal = costBreakdown([inn(1_000_000), out(600_000, "hpp"), out(400_000, "biaya_lain"), out(1, "biaya_tetap")]);
    expect(equal).toMatchObject({ breakEven: null, breakEvenReason: "VARIABLE_COST_TOO_HIGH", variableCostPermille: 1000 });
    const above = costBreakdown([inn(1_000_000), out(1_500_000, "hpp"), out(100_000, "biaya_tetap")]);
    expect(above).toMatchObject({ breakEven: null, breakEvenReason: "VARIABLE_COST_TOO_HIGH", variableCostPermille: 1500, grossProfit: -500_000 });
    // just below 1 still has a BEP
    expect(costBreakdown([inn(1_000_000), out(999_999, "hpp"), out(1, "biaya_tetap")]).breakEven).toBe(1_000_000);
  });

  it("baris belum dikategorikan dilaporkan terpisah: masuk laba bersih, tidak masuk HPP atau BEP", () => {
    const base = [inn(10_000_000), out(4_000_000, "hpp"), out(1_000_000, "biaya_lain"), out(2_000_000, "biaya_tetap")];
    const r = costBreakdown([...base, out(300_000, null), { type: "out", amount: 200_000, status: "confirmed" }]);
    expect(r).toMatchObject({
      cogs: 4_000_000,
      fixedCost: 2_000_000,
      otherCost: 1_000_000,
      uncategorized: 500_000,
      uncategorizedCount: 2,
      netProfit: 2_500_000,
      breakEven: 4_000_000,
      incomplete: true,
      estimate: true,
    });
    expect(costBreakdown(base).incomplete).toBe(false);
  });

  it("nominal besar tetap tepat (BigInt, tanpa float)", () => {
    // 999.999.999.989 x 999.999.999.999 / 999.999.999.000 = 1.000.000.000.988,0...: dengan float
    // hasilnya 1.000.000.000.988, padahal pembulatan ke atas yang benar 1.000.000.000.989.
    const r = costBreakdown([inn(999_999_999_999), out(999, "hpp"), out(999_999_999_989, "biaya_tetap")]);
    expect(r.breakEven).toBe(1_000_000_000_989);
    // Hasil di luar bilangan bulat aman ditolak, tidak dibulatkan diam-diam.
    expect(() => costBreakdown([inn(1_000_000_000_000), out(999_999_999_999, "hpp"), out(1_000_000_000_000, "biaya_tetap")])).toThrow();
  });

  it("menolak jenis, kategori, dan nominal tidak valid", () => {
    expect(() => costBreakdown([out(1, "bahan")])).toThrow();
    expect(() => costBreakdown([{ type: "x", amount: 1, status: "confirmed" }])).toThrow();
    expect(() => costBreakdown([inn(1.5)])).toThrow();
    expect(() => costBreakdown([inn(-1)])).toThrow();
  });
});
