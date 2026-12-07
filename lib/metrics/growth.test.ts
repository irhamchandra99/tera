import { describe, expect, it } from "vitest";
import { formatPercentX10, growth } from "./growth";

describe("pertumbuhan bulan ke bulan (SPEC 16.4)", () => {
  it("contoh SPEC: 300.000 ke 350.000 = +16,7%", () => {
    expect(growth(350_000, 300_000, true)).toEqual({ kind: "value", diff: 50_000, percentX10: 167, label: "+16,7%" });
  });

  it("contoh SPEC laba: -200.000 ke 100.000 = +150,0% (penyebut nilai mutlak)", () => {
    expect(growth(100_000, -200_000, true)).toMatchObject({ diff: 300_000, percentX10: 1500, label: "+150,0%" });
  });

  it("turun dan pembulatan setengah menjauhi nol", () => {
    expect(growth(250_000, 300_000, true)).toMatchObject({ diff: -50_000, label: "-16,7%" });
    // 1/2000 = 0,05% -> 0,1% (half away from zero)
    expect(growth(2_001, 2_000, true)).toMatchObject({ percentX10: 1, label: "+0,1%" });
    expect(growth(1_999, 2_000, true)).toMatchObject({ percentX10: -1, label: "-0,1%" });
    expect(growth(100, 100, true)).toMatchObject({ diff: 0, label: "+0,0%" });
  });

  it("belum ada pembanding: bulan sebelumnya tanpa transaksi, atau nilainya nol", () => {
    expect(growth(500, 0, true)).toEqual({ kind: "none" });
    expect(growth(500, 1000, false)).toEqual({ kind: "none" });
  });

  it("angka besar tetap tepat (bilangan bulat)", () => {
    expect(growth(1_000_000_000_000, 1, true)).toMatchObject({ percentX10: 999_999_999_999_000 });
    expect(formatPercentX10(-1005)).toBe("-100,5%");
  });
});
