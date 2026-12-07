import { describe, expect, it } from "vitest";
import { CHANNEL_KEYS, channelSummary, monthlySeries, type MetricRow } from "./series";
import { periodTotals } from "./totals";

const r = (trx_date: string, type: string, amount: number, channel = "cash", status = "confirmed"): MetricRow => ({ trx_date, type, amount, channel, status });

const rows: MetricRow[] = [
  r("2025-12-31", "in", 100),
  r("2026-01-05", "in", 1_000, "qris"),
  r("2026-01-06", "out", 300, "transfer"),
  r("2026-01-07", "prive", 200, "cash"),
  r("2026-01-08", "in", 9_999, "cash", "draft"),
  r("2026-03-01", "out", 50, "cash"),
];

describe("seri bulanan", () => {
  it("12 bulan berurutan, bulan kosong bernilai nol, draft diabaikan", () => {
    const s = monthlySeries(rows, "2026-03", 12);
    expect(s).toHaveLength(12);
    expect(s[0]?.period).toBe("2025-04");
    expect(s[11]?.period).toBe("2026-03");
    expect(s.find((p) => p.period === "2026-01")).toMatchObject({ totalIn: 1_000, totalOut: 300, totalPrive: 200, netProfit: 700, transactionCount: 3 });
    expect(s.find((p) => p.period === "2026-02")).toMatchObject({ totalIn: 0, totalOut: 0, netProfit: 0, transactionCount: 0 });
    expect(s.find((p) => p.period === "2025-12")?.totalIn).toBe(100);
  });

  it("melewati pergantian tahun", () => {
    expect(monthlySeries([], "2026-02", 3).map((p) => p.period)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });
});

describe("ringkasan per saluran (SPEC 16.3)", () => {
  it("semua saluran tampil; jumlah semua saluran sama dengan total periode", () => {
    const jan = rows.filter((x) => x.trx_date.startsWith("2026-01"));
    const lines = channelSummary(jan);
    expect(lines.map((l) => l.channel)).toEqual([...CHANNEL_KEYS]);
    const total = periodTotals(jan);
    expect(lines.reduce((s, l) => s + l.totalIn, 0)).toBe(total.totalIn);
    expect(lines.reduce((s, l) => s + l.totalOut, 0)).toBe(total.totalOut);
    expect(lines.reduce((s, l) => s + l.totalPrive, 0)).toBe(total.totalPrive);
    expect(lines.reduce((s, l) => s + l.net, 0)).toBe(total.totalIn - total.totalOut - total.totalPrive);
    expect(lines.find((l) => l.channel === "cash")).toEqual({ channel: "cash", totalIn: 0, totalOut: 0, totalPrive: 200, net: -200 });
  });

  it("bulan kosong: semua saluran nol", () => {
    expect(channelSummary([]).every((l) => l.totalIn === 0 && l.net === 0)).toBe(true);
  });
});
