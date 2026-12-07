import { describe, expect, it } from "vitest";
import { cashBalance, cashFlow, periodCash, type CashRow } from "./cash";

const row = (trx_date: string, type: string, amount: number, status = "confirmed"): CashRow => ({ trx_date, type, amount, status });

const rows: CashRow[] = [
  row("2026-01-10", "in", 500_000),
  row("2026-01-20", "out", 200_000),
  row("2026-02-03", "prive", 100_000),
  row("2026-02-04", "in", 50_000),
  row("2026-02-05", "in", 999_999, "draft"),
  row("2026-03-01", "out", 10_000),
];

describe("saldo kas (SPEC 16.2)", () => {
  it("arus kas: prive mengurangi kas, draft diabaikan", () => {
    expect(cashFlow(rows)).toBe(500_000 - 200_000 - 100_000 + 50_000 - 10_000);
  });

  it("saldoKas(t) = opening_cash + arus kas sampai t", () => {
    expect(cashBalance(1_000_000, rows, "2026-01-31")).toBe(1_300_000);
    expect(cashBalance(0, rows, "2026-02-03")).toBe(200_000);
  });

  it("saldo awal = hari sebelum tanggal 1; saldo akhir = tanggal terakhir", () => {
    expect(periodCash(1_000_000, rows, "2026-02-01", "2026-02-28", "2026-12-07")).toEqual({
      opening: 1_300_000,
      closing: 1_250_000,
      closingIsToday: false,
    });
  });

  it("periode berjalan: saldo akhir sampai hari ini", () => {
    expect(periodCash(0, rows, "2026-03-01", "2026-03-31", "2026-03-01")).toEqual({
      opening: 250_000,
      closing: 240_000,
      closingIsToday: true,
    });
  });

  it("periode masa depan: saldo akhir = saldo awal", () => {
    expect(periodCash(0, rows, "2027-01-01", "2027-01-31", "2026-12-07").closing).toBe(240_000);
  });

  it("saldo boleh negatif", () => {
    expect(cashBalance(0, [row("2026-01-01", "out", 5)], "2026-01-01")).toBe(-5);
  });
});
