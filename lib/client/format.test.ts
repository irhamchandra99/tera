import { describe, expect, it } from "vitest";
import {
  currentPeriod,
  etherscanTxUrl,
  formatPermille,
  formatRupiah,
  groupByPeriod,
  monthLabel,
  parseRupiah,
  periodRange,
  shiftPeriod,
  shortDate,
} from "./format";

describe("format rupiah", () => {
  it("memakai titik ribuan dan tanda minus", () => {
    expect(formatRupiah(0)).toBe("Rp0");
    expect(formatRupiah(60000)).toBe("Rp60.000");
    expect(formatRupiah(1234567)).toBe("Rp1.234.567");
    expect(formatRupiah(-1500)).toBe("-Rp1.500");
  });

  it("parse menerima angka bulat dengan atau tanpa titik ribuan", () => {
    expect(parseRupiah("60000")).toBe(60000);
    expect(parseRupiah("60.000")).toBe(60000);
    expect(parseRupiah("Rp 1.250.000")).toBe(1250000);
    expect(parseRupiah("1 000")).toBe(1000);
    expect(parseRupiah("0")).toBe(0);
    expect(parseRupiah("1000000000000")).toBe(1_000_000_000_000);
  });

  it("parse menolak desimal, negatif, huruf, pengelompokan salah, dan di atas 1 triliun", () => {
    for (const bad of ["", "abc", "1.5", "60.000,50", "-5", "1.00", "12.3456", "1000000000001", "6e4"]) {
      expect(parseRupiah(bad)).toBeNull();
    }
  });
});

describe("bulan", () => {
  it("label, geser, rentang", () => {
    expect(monthLabel("2026-01")).toBe("Januari 2026");
    expect(shiftPeriod("2026-01", -1)).toBe("2025-12");
    expect(shiftPeriod("2026-12", 1)).toBe("2027-01");
    expect(shiftPeriod("2026-05", 13)).toBe("2027-06");
    expect(periodRange("2028-02")).toEqual(["2028-02-01", "2028-02-29"]);
    expect(shortDate("2026-01-05")).toBe("5 Jan 2026");
  });

  it("bulan berjalan memakai zona Asia/Jakarta", () => {
    expect(currentPeriod(new Date("2026-01-31T17:00:00Z"))).toBe("2026-02");
    expect(currentPeriod(new Date("2026-01-31T16:59:59Z"))).toBe("2026-01");
  });

  it("grup per bulan, bulan terbaru dulu", () => {
    const groups = groupByPeriod([
      { trx_date: "2026-01-05", id: 1 },
      { trx_date: "2026-03-01", id: 2 },
      { trx_date: "2026-01-20", id: 3 },
    ]);
    expect(groups.map((g) => g.period)).toEqual(["2026-03", "2026-01"]);
    expect(groups[1]?.rows.map((r) => r.id)).toEqual([1, 3]);
  });
});

describe("tautan Etherscan", () => {
  it("hanya untuk hash tx yang valid", () => {
    const hash = `0x${"ab".repeat(32)}`;
    expect(etherscanTxUrl(hash)).toBe(`https://sepolia.etherscan.io/tx/${hash}`);
    expect(etherscanTxUrl(null)).toBeNull();
    expect(etherscanTxUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("format persen dari per mil", () => {
  it("satu desimal dengan koma", () => {
    expect(formatPermille(605)).toBe("60,5%");
    expect(formatPermille(0)).toBe("0,0%");
    expect(formatPermille(1000)).toBe("100,0%");
    expect(formatPermille(1500)).toBe("150,0%");
    expect(formatPermille(-25)).toBe("-2,5%");
  });
});
