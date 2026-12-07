import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import { ChainConfigError, checkChainEnv, loadChainEnv } from "./config";
import { redact } from "./errors";

const KEY = generatePrivateKey();
const ADDRESS = privateKeyToAccount(KEY).address;
const BASE = {
  SEAL_MODE: "contract",
  SEPOLIA_RPC_URL: "https://rpc.example.invalid/key-abcdef123456",
  PLATFORM_PRIVATE_KEY: KEY,
  PLATFORM_ADDRESS: ADDRESS,
  TERA_CONTRACT_ADDRESS: "0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C",
};

function problems(env: Record<string, string>): string[] {
  try {
    loadChainEnv(env);
    return [];
  } catch (error) {
    expect(error).toBeInstanceOf(ChainConfigError);
    return (error as ChainConfigError).problems;
  }
}

describe("validasi env blockchain", () => {
  it("env lengkap: Sepolia, margin bawaan 20, kunci tidak ada di config", () => {
    const loaded = loadChainEnv(BASE);
    expect(loaded.config.chainId).toBe(11155111);
    expect(loaded.config.gasMarginPercent).toBe(20n);
    expect(loaded.account.address).toBe(ADDRESS);
    expect(JSON.stringify(loaded.config, (_k, v) => (typeof v === "bigint" ? v.toString() : v))).not.toContain(KEY.slice(2));
  });

  it("anvil hanya bila diminta eksplisit (tes)", () => {
    expect(loadChainEnv(BASE, { allowLocalChain: true }).config.chainId).toBe(31337);
  });

  it("env kosong: setiap variabel wajib disebut namanya", () => {
    const list = problems({}).join(" ");
    for (const name of ["SEPOLIA_RPC_URL", "PLATFORM_PRIVATE_KEY", "PLATFORM_ADDRESS", "TERA_CONTRACT_ADDRESS"]) {
      expect(list).toContain(name);
    }
    expect(checkChainEnv({}).length).toBeGreaterThanOrEqual(4);
  });

  it("kunci salah format: pesan menyebut nama variabel, bukan nilainya", () => {
    const bad = `0x${"zz".repeat(32)}`;
    const almost = KEY.slice(0, 60);
    for (const value of [bad, almost, KEY.slice(2)]) {
      const error = (() => {
        try {
          loadChainEnv({ ...BASE, PLATFORM_PRIVATE_KEY: value });
        } catch (e) {
          return e as Error;
        }
        throw new Error("harus gagal");
      })();
      expect(error.message).toContain("PLATFORM_PRIVATE_KEY");
      expect(error.message).not.toContain(value);
      expect(error.message).not.toContain(KEY.slice(2, 20));
    }
  });

  it("PLATFORM_ADDRESS harus cocok dengan kunci", () => {
    const other = privateKeyToAccount(generatePrivateKey()).address;
    expect(problems({ ...BASE, PLATFORM_ADDRESS: other }).join(" ")).toContain("tidak sama");
  });

  it("TERA_CONTRACT_ADDRESS wajib di mode contract, opsional di tx-data", () => {
    const rest: Record<string, string> = { ...BASE };
    delete rest.TERA_CONTRACT_ADDRESS;
    expect(problems(rest).join(" ")).toContain("TERA_CONTRACT_ADDRESS");
    expect(loadChainEnv({ ...rest, SEAL_MODE: "tx-data" }).config.contractAddress).toBeNull();
    expect(problems({ ...BASE, TERA_CONTRACT_ADDRESS: "0x123" }).join(" ")).toContain("TERA_CONTRACT_ADDRESS");
  });

  it("SEAL_MODE dan SEAL_GAS_MARGIN_PERCENT divalidasi", () => {
    expect(problems({ ...BASE, SEAL_MODE: "blob" }).join(" ")).toContain("SEAL_MODE");
    for (const m of ["-1", "1.5", "abc", "501"]) {
      expect(problems({ ...BASE, SEAL_GAS_MARGIN_PERCENT: m }).join(" ")).toContain("SEAL_GAS_MARGIN_PERCENT");
    }
    expect(loadChainEnv({ ...BASE, SEAL_GAS_MARGIN_PERCENT: "35" }).config.gasMarginPercent).toBe(35n);
  });

  it("redact menyensor tanpa peduli huruf besar/kecil", () => {
    const secret = KEY.slice(2);
    expect(redact(`x ${secret.toUpperCase()} y`, [secret])).toBe("x <redacted> y");
  });
});
