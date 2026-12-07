import { describe, expect, it } from "vitest";
import { periodTotals } from "./totals";

describe("periodTotals (SPEC 16.1)", () => {
  it("prive tidak mengurangi laba bersih dan draft diabaikan", () => {
    const t = periodTotals([
      { type: "in", amount: 500_000, status: "confirmed" },
      { type: "out", amount: 200_000, status: "confirmed" },
      { type: "prive", amount: 100_000, status: "confirmed" },
      { type: "in", amount: 999_999, status: "draft" },
    ]);
    expect(t).toEqual({ totalIn: 500_000, totalOut: 200_000, totalPrive: 100_000, netProfit: 300_000, transactionCount: 3 });
  });

  it("laba bersih boleh negatif", () => {
    expect(periodTotals([{ type: "out", amount: 50, status: "confirmed" }]).netProfit).toBe(-50);
  });

  it("menolak jenis dan nominal tidak valid", () => {
    expect(() => periodTotals([{ type: "x", amount: 1, status: "confirmed" }])).toThrow();
    expect(() => periodTotals([{ type: "in", amount: 1.5, status: "confirmed" }])).toThrow();
  });
});
