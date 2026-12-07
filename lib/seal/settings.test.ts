import { describe, expect, it } from "vitest";
import { SealSettingsError, loadSealSettings } from "./settings";

describe("pengaturan segel dari env", () => {
  it("nilai bawaan", () => {
    expect(loadSealSettings({ APP_BASE_URL: "https://tera.example/" })).toEqual({
      mode: "contract",
      allowCurrentPeriod: false,
      pendingTimeoutMinutes: 30,
      receiptTimeoutMs: 60_000,
      appBaseUrl: "https://tera.example",
    });
  });

  it("menolak nilai tidak valid dengan nama variabel", () => {
    try {
      loadSealSettings({
        SEAL_MODE: "x",
        ALLOW_SEAL_CURRENT_PERIOD: "ya",
        SEAL_PENDING_TIMEOUT_MINUTES: "0",
        SEAL_RECEIPT_TIMEOUT_SECONDS: "abc",
      });
      throw new Error("harus gagal");
    } catch (error) {
      expect(error).toBeInstanceOf(SealSettingsError);
      const text = (error as SealSettingsError).problems.join(" ");
      for (const name of ["SEAL_MODE", "ALLOW_SEAL_CURRENT_PERIOD", "SEAL_PENDING_TIMEOUT_MINUTES", "SEAL_RECEIPT_TIMEOUT_SECONDS", "APP_BASE_URL"]) {
        expect(text).toContain(name);
      }
    }
  });

  it("ALLOW_SEAL_CURRENT_PERIOD=true dan tx-data", () => {
    const s = loadSealSettings({ APP_BASE_URL: "http://localhost:3000", ALLOW_SEAL_CURRENT_PERIOD: "true", SEAL_MODE: "tx-data" });
    expect(s.allowCurrentPeriod).toBe(true);
    expect(s.mode).toBe("tx-data");
  });
});
