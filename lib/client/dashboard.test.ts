import { describe, expect, it } from "vitest";
import { DEFAULT_ALERT_CONFIG } from "@/lib/metrics/alerts";
import { buildDashboard, type DashboardRow } from "./dashboard";

const row = (trx_date: string, type: string, amount: number, channel = "cash", source = "manual"): DashboardRow => ({
  trx_date,
  type,
  amount,
  channel,
  source,
  status: "confirmed",
});

const TODAY = "2026-12-07";

describe("data dasbor", () => {
  const rows = [
    row("2026-10-03", "in", 300_000, "qris"),
    row("2026-10-04", "out", 100_000),
    row("2026-11-02", "in", 350_000, "transfer"),
    row("2026-11-03", "prive", 50_000),
    row("2026-12-01", "out", 20_000),
  ];

  it("ringkasan, pertumbuhan, saluran, seri 12 bulan", () => {
    const d = buildDashboard(rows, 1_000_000, "2026-11", TODAY, DEFAULT_ALERT_CONFIG);
    expect(d.isCurrentMonth).toBe(false);
    expect(d.summary.totals).toMatchObject({ totalIn: 350_000, totalOut: 0, totalPrive: 50_000, netProfit: 350_000 });
    expect(d.summary.cash).toEqual({ opening: 1_200_000, closing: 1_500_000, closingIsToday: false });
    expect(d.growth.totalIn).toMatchObject({ kind: "value", label: "+16,7%" });
    expect(d.growth.totalOut).toMatchObject({ kind: "value", diff: -100_000, label: "-100,0%" }); // 100.000 -> 0
    expect(d.series).toHaveLength(12);
    expect(d.series[11]?.period).toBe("2026-11");
    expect(d.channels.find((c) => c.channel === "transfer")?.totalIn).toBe(350_000);
  });

  it("bulan kosong dan bulan pertama: belum ada pembanding, semua nol", () => {
    const empty = buildDashboard(rows, 0, "2026-09", TODAY, DEFAULT_ALERT_CONFIG);
    expect(empty.summary.totals.transactionCount).toBe(0);
    expect(empty.growth.netProfit).toEqual({ kind: "none" });
    const first = buildDashboard(rows, 0, "2026-10", TODAY, DEFAULT_ALERT_CONFIG);
    expect(first.growth.totalIn).toEqual({ kind: "none" });
  });

  it("bulan berjalan dan peringatan memakai hari ini; riwayat < 35 hari = data belum cukup", () => {
    const d = buildDashboard(rows, 0, "2026-12", TODAY, DEFAULT_ALERT_CONFIG);
    expect(d.isCurrentMonth).toBe(true);
    expect(d.summary.cash.closingIsToday).toBe(true);
    expect(d.alerts.spend).toEqual({ kind: "ok", thisWeek: 20_000, baseline: 0 });
    const young = buildDashboard([row("2026-11-20", "in", 5)], 0, "2026-12", TODAY, DEFAULT_ALERT_CONFIG);
    expect(young.alerts.spend).toEqual({ kind: "insufficient-data" });
  });
});

describe("data dasbor: HPP, BEP, dan saldo kas (langkah B2)", () => {
  const cat = (trx_date: string, type: string, amount: number, category: string | null): DashboardRow => ({
    trx_date,
    type,
    amount,
    channel: "cash",
    source: "manual",
    status: "confirmed",
    category,
  });
  const rows = [
    cat("2026-10-31", "in", 999_999, null), // bulan lain: tidak masuk analisis November
    cat("2026-11-02", "in", 10_000_000, null),
    cat("2026-11-03", "out", 4_000_000, "hpp"),
    cat("2026-11-04", "out", 1_000_000, "biaya_lain"),
    cat("2026-11-05", "out", 2_000_000, "biaya_tetap"),
    cat("2026-11-06", "prive", 500_000, null),
  ];

  it("memakai costBreakdown untuk bulan terpilih saja, dengan posisi, komposisi, dan grafik BEP", () => {
    const d = buildDashboard(rows, 0, "2026-11", TODAY, DEFAULT_ALERT_CONFIG);
    expect(d.costs.breakdown).toMatchObject({ revenue: 10_000_000, cogs: 4_000_000, grossProfit: 6_000_000, breakEven: 4_000_000, incomplete: false });
    expect(d.costs.position).toMatchObject({ status: "above", diff: 6_000_000 });
    expect(d.costs.composition.total).toBe(7_000_000);
    expect(d.costs.chart?.breakEven).toEqual({ x: 4_000_000, y: 4_000_000 });
    expect(d.cashBalances).toHaveLength(12);
    expect(d.cashBalances.at(-1)).toEqual({ period: "2026-11", closing: 999_999 + 10_000_000 - 7_000_000 - 500_000, untilToday: false });
  });

  it("pengeluaran lama tanpa kategori: incomplete; bulan tanpa omzet: BEP null tanpa grafik", () => {
    const d = buildDashboard([...rows, cat("2026-11-07", "out", 300_000, null)], 0, "2026-11", TODAY, DEFAULT_ALERT_CONFIG);
    expect(d.costs.breakdown).toMatchObject({ incomplete: true, uncategorizedCount: 1, uncategorized: 300_000 });
    const empty = buildDashboard(rows, 0, "2026-09", TODAY, DEFAULT_ALERT_CONFIG);
    expect(empty.costs.breakdown.breakEvenReason).toBe("NO_REVENUE");
    expect(empty.costs.chart).toBeNull();
    expect(empty.costs.position).toBeNull();
  });
});
