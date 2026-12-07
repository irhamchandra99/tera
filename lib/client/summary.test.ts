import { describe, expect, it } from "vitest";
import { buildMonthSummary } from "./summary";

describe("ringkasan bulan", () => {
  it("total bulan, saldo awal dan akhir, label data contoh", () => {
    const month = [
      { type: "in", amount: 300_000, status: "confirmed", source: "sample", trx_date: "2026-02-02" },
      { type: "out", amount: 100_000, status: "confirmed", source: "manual", trx_date: "2026-02-03" },
      { type: "prive", amount: 50_000, status: "confirmed", source: "manual", trx_date: "2026-02-04" },
    ];
    const cash = [{ type: "in", amount: 1_000_000, status: "confirmed", trx_date: "2026-01-10" }, ...month];
    const s = buildMonthSummary(month, cash, 200_000, "2026-02", "2026-12-07");
    expect(s.totals).toEqual({ totalIn: 300_000, totalOut: 100_000, totalPrive: 50_000, netProfit: 200_000, transactionCount: 3 });
    expect(s.cash).toEqual({ opening: 1_200_000, closing: 1_350_000, closingIsToday: false });
    expect(s.sample).toBe(true);
  });
});
