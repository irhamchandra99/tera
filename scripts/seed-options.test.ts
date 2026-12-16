import { describe, expect, it } from "vitest";
import { demoCredentials, parseSeedOptions } from "./seed-options.mjs";

describe("opsi db:seed", () => {
  it("memilih mode akun", () => {
    expect(parseSeedOptions([])).toEqual({ mode: "reuse", dryRun: false, reset: false });
    expect(parseSeedOptions(["--reset"])).toEqual({ mode: "reuse", dryRun: false, reset: true });
    expect(parseSeedOptions(["--new-account"])).toEqual({ mode: "new-account", dryRun: false, reset: false });
    expect(parseSeedOptions(["--from-env"])).toEqual({ mode: "from-env", dryRun: false, reset: false });
    expect(parseSeedOptions(["--from-env", "--dry-run"])).toEqual({ mode: "from-env", dryRun: true, reset: false });
  });

  it("menolak gabungan yang bertentangan", () => {
    expect(() => parseSeedOptions(["--new-account", "--from-env"])).toThrow(/Pilih salah satu/);
    expect(() => parseSeedOptions(["--from-env", "--reset"])).toThrow(/--from-env dan --reset/);
    expect(() => parseSeedOptions(["--new-account", "--reset"])).toThrow(/--new-account dan --reset/);
  });
});

describe("kredensial demo dari environment", () => {
  it("mengembalikan nilai env; hanya email yang dirapikan", () => {
    expect(demoCredentials({ DEMO_EMAIL: " demo@example.com ", DEMO_PASSWORD: "Contoh 1!" })).toEqual({ email: "demo@example.com", password: "Contoh 1!" });
  });

  it("menyebut variabel yang kosong tanpa membocorkan nilai lain", () => {
    expect(() => demoCredentials({})).toThrow("DEMO_EMAIL dan DEMO_PASSWORD belum diisi");
    expect(() => demoCredentials({ DEMO_EMAIL: "demo@example.com", DEMO_PASSWORD: "  " })).toThrow("--from-env: DEMO_PASSWORD belum diisi di .env.local.");
    expect(() => demoCredentials({ DEMO_EMAIL: "", DEMO_PASSWORD: "Contoh1!" })).toThrow("--from-env: DEMO_EMAIL belum diisi di .env.local.");
  });
});
