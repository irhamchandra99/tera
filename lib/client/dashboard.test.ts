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
