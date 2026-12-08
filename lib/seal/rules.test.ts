import { describe, expect, it } from "vitest";
import { annualReadiness, annualWindow, jakartaDate, joinIndonesian, monthlyWindow, uncategorizedExpenses } from "./rules";

const at = (iso: string) => new Date(iso);

describe("tanggal Asia/Jakarta", () => {
  it("17.00 UTC sudah hari berikutnya di Jakarta", () => {
    expect(jakartaDate(at("2026-11-30T16:59:59Z"))).toBe("2026-11-30");
    expect(jakartaDate(at("2026-11-30T17:00:00Z"))).toBe("2026-12-01");
  });
});

describe("BR-09 segel bulanan", () => {
  const now = at("2026-12-07T05:00:00Z");
  it("periode lampau boleh, periode depan ditolak", () => {
    expect(monthlyWindow("2026-11", now, false)).toEqual({ ok: true, coveredUntil: null });
    expect(monthlyWindow("2027-01", now, true).ok).toBe(false);
  });
  it("periode berjalan ditolak, kecuali ALLOW_SEAL_CURRENT_PERIOD (covered_until hari ini)", () => {
    const strict = monthlyWindow("2026-12", now, false);
    expect(strict.ok).toBe(false);
    expect(monthlyWindow("2026-12", now, true)).toEqual({ ok: true, coveredUntil: "2026-12-07" });
  });
  it("hari terakhir periode boleh disegel penuh", () => {
    expect(monthlyWindow("2026-11", at("2026-11-30T10:00:00Z"), false)).toEqual({ ok: true, coveredUntil: null });
    expect(monthlyWindow("2026-02", at("2026-02-28T10:00:00Z"), true)).toEqual({ ok: true, coveredUntil: null });
  });
});

describe("BR-11 segel tahunan", () => {
  const now = at("2026-12-07T05:00:00Z");
  it("tahun lampau boleh; tahun berjalan hanya dengan flag", () => {
    expect(annualWindow("2025", now, false)).toEqual({ ok: true, coveredUntil: null });
    expect(annualWindow("2026", now, false).ok).toBe(false);
    expect(annualWindow("2026", now, true)).toEqual({ ok: true, coveredUntil: "2026-12-07" });
    expect(annualWindow("2026", at("2026-12-31T05:00:00Z"), true)).toEqual({ ok: true, coveredUntil: null });
    expect(annualWindow("2027", now, true).ok).toBe(false);
  });

  it("menyebut bulan yang belum disegel", () => {
    const r = annualReadiness("2026", ["2026-03", "2026-07", "2026-01", "2026-03"], ["2026-01"]);
    expect(r).toEqual({
      ok: false,
      missing: ["2026-03", "2026-07"],
      message: "Bulan Maret dan Juli 2026 belum disegel. Segel dulu laporan bulanannya.",
    });
  });

  it("butuh minimal satu laporan bulanan tersegel", () => {
    expect(annualReadiness("2026", [], []).ok).toBe(false);
    expect(annualReadiness("2026", ["2026-01"], ["2026-01"])).toEqual({ ok: true });
  });

  it("joinIndonesian", () => {
    expect(joinIndonesian(["Maret"])).toBe("Maret");
    expect(joinIndonesian(["Maret", "Juli", "Agustus"])).toBe("Maret, Juli, dan Agustus");
  });
});

describe("pengeluaran tanpa kategori (SPEC 3.0 versi 4.0)", () => {
  const row = (trx_date: string, type: string, category: string | null, item = "Barang") => ({ trx_date, type, category, item });

  it("null bila semua pengeluaran berkategori; pemasukan dan prive tidak diperiksa", () => {
    expect(uncategorizedExpenses("2026-01", [row("2026-01-02", "out", "hpp"), row("2026-01-03", "in", null), row("2026-01-04", "prive", null)])).toBeNull();
    expect(uncategorizedExpenses("2026-01", [])).toBeNull();
  });

  it("menyebut jumlah, bulan, dan paling banyak tiga contoh urut tanggal", () => {
    const r = uncategorizedExpenses("2026-01", [
      row("2026-01-20", "out", null, "D"),
      row("2026-01-05", "out", null, "A"),
      row("2026-01-06", "out", null, "B"),
      row("2026-01-07", "out", "hpp", "X"),
      { trx_date: "2026-01-08", type: "out", item: "C" }, // category tidak terbaca sama sekali
    ]);
    expect(r?.count).toBe(4);
    expect(r?.message).toContain("Ada 4 pengeluaran pada Januari 2026 yang belum punya kategori");
    expect(r?.message).toContain('"A" (5 Januari 2026), "B" (6 Januari 2026), "C" (8 Januari 2026), dan 1 lainnya');
    expect(r?.message).not.toContain('"X"');
  });
});
