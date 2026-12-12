/** Render smoke tests for the B2 dashboard components (server-side render, no DOM library). */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { breakEvenChart, breakEvenPosition, costComposition, monthlyCashBalances } from "@/lib/metrics/charts";
import { costBreakdown, type CostRow } from "@/lib/metrics/costs";
import { T } from "@/lib/text";
import { BreakEvenChart } from "./BreakEvenChart";
import { CashBalanceChart } from "./CashBalanceChart";
import { CostCards } from "./CostCards";
import { CostCompositionChart } from "./CostCompositionChart";

const inn = (amount: number): CostRow => ({ type: "in", amount, status: "confirmed", category: null });
const out = (amount: number, category: string | null): CostRow => ({ type: "out", amount, status: "confirmed", category });
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/<!-- -->/g, "");

describe("komponen analisis biaya (langkah B2)", () => {
  const b = costBreakdown([inn(10_000_000), out(4_000_000, "hpp"), out(1_000_000, "biaya_lain"), out(2_000_000, "biaya_tetap")]);

  it("kartu: tujuh angka, BEP berlabel Estimasi, posisi di atas BEP, catatan kategori", () => {
    const h = html(createElement(CostCards, { breakdown: b, position: breakEvenPosition(b), isCurrentMonth: false }));
    for (const id of ["cost-revenue", "cost-cogs", "cost-gross-profit", "cost-fixed", "cost-other", "cost-net-profit", "cost-bep", "cost-bep-estimate"]) {
      expect(h).toContain(`data-testid="${id}"`);
    }
    expect(h).toContain("Rp4.000.000 ");
    expect(h).toContain(T.costs.estimate);
    expect(h).toContain('data-status="above"');
    // Nominal ditebalkan; tanda + tidak diulang karena sudah disebut "lebih".
    expect(h.replace(/<\/?strong>/g, "")).toContain("Omzet bulan ini di atas BEP: lebih Rp6.000.000 (150,0%).");
    expect(h).toContain(T.costs.breakEvenNote);
    expect(h).not.toContain("cost-incomplete");
  });

  it("kartu: BEP null menampilkan alasan; incomplete menampilkan peringatan dengan jumlah transaksi", () => {
    const none = costBreakdown([out(5, null), out(500, "biaya_tetap")]);
    const h = html(createElement(CostCards, { breakdown: none, position: null, isCurrentMonth: true }));
    expect(h).toContain(T.costs.reasons.NO_REVENUE as string);
    expect(h).toContain('data-reason="NO_REVENUE"');
    expect(h).toContain('data-testid="cost-incomplete"');
    expect(h).toContain("1 pengeluaran (Rp5) belum dikategorikan");
    expect(h).not.toContain("cost-bep-position");
  });

  it("grafik komposisi dan grafik BEP punya tabel angka", () => {
    const comp = html(createElement(CostCompositionChart, { composition: costComposition(b), monthLabel: "November 2026" }));
    expect(comp).toContain('data-testid="cost-composition-table"');
    expect(comp).toContain("57,1%"); // 4.000.000 / 7.000.000
    const bep = html(createElement(BreakEvenChart, { chart: breakEvenChart(b)!, monthLabel: "November 2026" }));
    expect(bep).toContain('data-testid="bep-point"');
    expect(bep).toContain('data-testid="bep-chart-table"');
    expect(bep).toContain("Rp9.500.000"); // total biaya di ujung sumbu
    const empty = html(createElement(CostCompositionChart, { composition: costComposition(costBreakdown([])), monthLabel: "Mei 2026" }));
    expect(empty).toContain(T.costs.compositionEmpty);
  });

  it("grafik saldo kas: saldo negatif ditandai, bulan depan 'belum berjalan'", () => {
    const balances = monthlyCashBalances(0, [{ trx_date: "2026-11-02", type: "out", amount: 100, status: "confirmed" }], "2026-12", "2026-11-30", 2);
    const h = html(createElement(CashBalanceChart, { balances, labels: ["November 2026", "Desember 2026"] }));
    expect(h).toContain("-Rp100");
    expect(h).toContain("cash-dot negative");
    expect(h).toContain(T.cashChart.future);
  });
});
