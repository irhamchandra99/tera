import { describe, expect, it } from "vitest";
import { DEFAULT_ALERT_CONFIG, cashLowAlert, parseAlertConfig, spendSpikeAlert } from "./alerts";
import type { CashRow } from "./cash";
import { addDays } from "./dates";

const TODAY = "2026-12-07";
const row = (trx_date: string, type: string, amount: number, status = "confirmed"): CashRow => ({ trx_date, type, amount, status });
const cfg = DEFAULT_ALERT_CONFIG;

describe("konfigurasi ALERT_*", () => {
  it("kosong atau tidak valid memakai bawaan", () => {
    expect(parseAlertConfig({})).toEqual(cfg);
    expect(parseAlertConfig({ ALERT_CASH_LOW_DAYS: "abc", ALERT_SPEND_SPIKE_PERCENT: "-5", ALERT_SPEND_SPIKE_MIN_RUPIAH: "1.5" })).toEqual(cfg);
    expect(parseAlertConfig({ ALERT_CASH_LOW_DAYS: "0" }).cashLowDays).toBe(7);
  });
  it("nilai valid dipakai", () => {
    expect(parseAlertConfig({ ALERT_CASH_LOW_DAYS: "10", ALERT_SPEND_SPIKE_PERCENT: "200", ALERT_SPEND_SPIKE_MIN_RUPIAH: "0" })).toEqual({
      cashLowDays: 10,
      spendSpikePercent: 200,
      spendSpikeMinRupiah: 0,
    });
  });
});

describe("kas menipis (SPEC 16.5)", () => {
  // 30 days of 10.000 spending (out + prive) -> rataKeluarHarian = 10.000; threshold = 70.000.
  const spend = Array.from({ length: 30 }, (_, i) => row(addDays(TODAY, -i), i % 2 ? "out" : "prive", 10_000));

  it("saldo nol atau minus: habis", () => {
    expect(cashLowAlert(300_000, spend, TODAY, cfg)).toEqual({ kind: "empty", balance: 0 });
    expect(cashLowAlert(0, [], TODAY, cfg)).toEqual({ kind: "empty", balance: 0 });
  });

  it("tepat di ambang (saldo = rata x hari): tidak ada peringatan", () => {
    expect(cashLowAlert(370_000, spend, TODAY, cfg)).toMatchObject({ kind: "ok", balance: 70_000, dailyOut: 10_000 });
  });

  it("di bawah ambang: peringatan dengan N = floor(saldo / rata)", () => {
    expect(cashLowAlert(369_999, spend, TODAY, cfg)).toEqual({ kind: "low", balance: 69_999, dailyOut: 10_000, days: 6 });
  });

  it("transaksi di luar 30 hari tidak ikut rata-rata; pembulatan ke bawah", () => {
    const rows = [row(addDays(TODAY, -30), "out", 1_000_000), row(TODAY, "out", 29)];
    expect(cashLowAlert(2_000_000, rows, TODAY, cfg)).toMatchObject({ kind: "ok", dailyOut: 0 });
  });
});

describe("pengeluaran melonjak (SPEC 16.5)", () => {
  const firstOld = row(addDays(TODAY, -35), "in", 1);
  // 28 days before the last 7: 400.000 total -> dasar = 100.000.
  const baseline = [row(addDays(TODAY, -7), "out", 200_000), row(addDays(TODAY, -34), "out", 200_000)];

  it("riwayat kurang dari 35 hari: data belum cukup", () => {
    expect(spendSpikeAlert([row(addDays(TODAY, -34), "out", 5)], TODAY, cfg)).toEqual({ kind: "insufficient-data" });
    expect(spendSpikeAlert([], TODAY, cfg)).toEqual({ kind: "insufficient-data" });
  });

  it("tepat di ambang persen dan ambang rupiah: peringatan", () => {
    const rows = [firstOld, ...baseline, row(TODAY, "out", 250_000)];
    // 250.000 x 100 >= 100.000 x 150 and 250.000 - 100.000 >= 100.000
    expect(spendSpikeAlert(rows, TODAY, { ...cfg, spendSpikeMinRupiah: 150_000 })).toEqual({
      kind: "spike",
      thisWeek: 250_000,
      baseline: 100_000,
      percentLabel: "150,0%",
    });
  });

  it("di bawah ambang persen: tidak ada peringatan", () => {
    const rows = [firstOld, ...baseline, row(TODAY, "out", 149_999)];
    expect(spendSpikeAlert(rows, TODAY, cfg)).toMatchObject({ kind: "ok", thisWeek: 149_999, baseline: 100_000 });
  });

  it("lewat ambang persen tetapi selisih rupiah kurang: tidak ada peringatan", () => {
    const rows = [firstOld, ...baseline, row(TODAY, "out", 199_999)];
    expect(spendSpikeAlert(rows, TODAY, cfg).kind).toBe("ok");
    const rows2 = [firstOld, ...baseline, row(TODAY, "out", 200_000)];
    expect(spendSpikeAlert(rows2, TODAY, cfg).kind).toBe("spike");
  });

  it("dasar nol tidak memicu peringatan; prive tidak dihitung", () => {
    expect(spendSpikeAlert([firstOld, row(TODAY, "out", 9_999_999)], TODAY, cfg).kind).toBe("ok");
    const rows = [firstOld, ...baseline, row(TODAY, "prive", 9_999_999)];
    expect(spendSpikeAlert(rows, TODAY, cfg)).toMatchObject({ kind: "ok", thisWeek: 0 });
  });
});
