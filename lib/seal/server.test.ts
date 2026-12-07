/**
 * Route-level checks for POST /api/reports/[period]/seal and /api/reports/annual/[year]/seal:
 * authentication, input validation, ownership, and config errors. Database, Storage and chain
 * are replaced; the seal flow itself is covered by seal.anvil.test.ts.
 */
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SealService } from "./service";

const users = new Map<string, string>([["token-owner", "owner-1"], ["token-nobiz", "owner-2"]]);
const businesses = new Map([["owner-1", { id: "11111111-1111-4111-8111-111111111111", ownerId: "owner-1", name: "Usaha Fiktif" }]]);

vi.mock("@/lib/supabase/server", () => ({
  serviceClient: () => ({}),
  getRequestUser: async (request: Request) => {
    const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
    const id = users.get(token);
    return id ? { id } : null;
  },
}));

vi.mock("./store-pg", () => ({
  PgSealStore: class {
    async findBusinessByOwner(ownerId: string) {
      return businesses.get(ownerId) ?? null;
    }
  },
}));

vi.mock("@/lib/supabase/pg", () => ({
  withAdvisoryLock: <T>(_key: string, fn: () => Promise<T>) => fn(),
}));

const { handleSealRequest } = await import("./server");

const KEY = generatePrivateKey();
const savedEnv = { ...process.env };

function post(path: string, token: string | null, body?: string): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body,
  });
}

async function json(res: Response) {
  return (await res.json()) as { error?: { code: string; message: string }; status?: string };
}

const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  errorSpy.mockClear();
});

afterAll(() => {
  process.env = savedEnv;
  vi.restoreAllMocks();
});

describe("route segel", () => {
  it("tanpa sesi: 401 UNAUTHORIZED", async () => {
    const res = await handleSealRequest(post("/api/reports/2026-11/seal", null), { kind: "monthly", period: "2026-11" });
    expect(res.status).toBe(401);
    expect((await json(res)).error?.code).toBe("UNAUTHORIZED");
    const bad = await handleSealRequest(post("/x", "token-salah"), { kind: "monthly", period: "2026-11" });
    expect(bad.status).toBe(401);
  });

  it("periode atau tahun tidak valid: 400 INVALID_PERIOD", async () => {
    for (const period of ["2026-13", "2026-1", "２０２６-11", "2026-11 ", "../2026-11"]) {
      const res = await handleSealRequest(post("/x", "token-owner"), { kind: "monthly", period });
      expect(res.status).toBe(400);
      expect((await json(res)).error?.code).toBe("INVALID_PERIOD");
    }
    const res = await handleSealRequest(post("/x", "token-owner"), { kind: "annual", year: "26" });
    expect((await json(res)).error?.code).toBe("INVALID_PERIOD");
  });

  it("konfigurasi belum lengkap: 503 CONFIG_ERROR, log hanya nama variabel", async () => {
    process.env = { ...savedEnv, PLATFORM_PRIVATE_KEY: `0x${"z".repeat(64)}`, SEPOLIA_RPC_URL: "", APP_BASE_URL: "" };
    const res = await handleSealRequest(post("/x", "token-owner"), { kind: "monthly", period: "2026-11" });
    expect(res.status).toBe(503);
    const body = await json(res);
    expect(body.error?.code).toBe("CONFIG_ERROR");
    const logged = errorSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("PLATFORM_PRIVATE_KEY");
    expect(logged).not.toContain("z".repeat(64));
    expect(JSON.stringify(body)).not.toContain("PLATFORM_PRIVATE_KEY");
  });

  describe("dengan konfigurasi lengkap", () => {
    beforeEach(() => {
      process.env = {
        ...savedEnv,
        SEAL_MODE: "contract",
        SEPOLIA_RPC_URL: "https://rpc.example.invalid",
        PLATFORM_PRIVATE_KEY: KEY,
        PLATFORM_ADDRESS: privateKeyToAccount(KEY).address,
        TERA_CONTRACT_ADDRESS: "0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C",
        APP_BASE_URL: "http://localhost:3000",
      };
    });

    it("pengguna tanpa usaha: 404 BUSINESS_NOT_FOUND", async () => {
      const res = await handleSealRequest(post("/x", "token-nobiz"), { kind: "monthly", period: "2026-11" });
      expect(res.status).toBe(404);
      expect((await json(res)).error?.code).toBe("BUSINESS_NOT_FOUND");
    });

    it("isi permintaan divalidasi zod: business_id dari klien ditolak", async () => {
      for (const body of ["{", '{"business_id":"x"}', '{"resend":"ya"}']) {
        const res = await handleSealRequest(post("/x", "token-owner", body), { kind: "monthly", period: "2026-11" });
        expect(res.status).toBe(400);
        expect((await json(res)).error?.code).toBe("INVALID_INPUT");
      }
    });

    it("usaha selalu milik pengguna yang masuk; resend diteruskan", async () => {
      const monthly = vi.spyOn(SealService.prototype, "sealMonthly").mockResolvedValue({
        status: "pending",
        canResend: false,
        message: "menunggu",
        report: {} as never,
      });
      const annual = vi.spyOn(SealService.prototype, "sealAnnual").mockRejectedValue(new Error("boom"));
      const res = await handleSealRequest(post("/x", "token-owner", '{"resend":true}'), { kind: "monthly", period: "2026-11" });
      expect(res.status).toBe(202);
      expect(monthly).toHaveBeenCalledWith(businesses.get("owner-1"), "owner-1", "2026-11", { resend: true });

      const failed = await handleSealRequest(post("/x", "token-owner"), { kind: "annual", year: "2025" });
      expect(failed.status).toBe(500);
      expect((await json(failed)).error?.code).toBe("INTERNAL");
      expect(annual).toHaveBeenCalledWith(businesses.get("owner-1"), "owner-1", "2025", { resend: undefined });
      expect(errorSpy.mock.calls.flat().join(" ")).not.toContain(KEY.slice(2));
    });
  });
});
