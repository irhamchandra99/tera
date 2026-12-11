/**
 * GET /api/verify/[docId] handler: allowed fields only, uniform not-found, rate limit, no raw
 * errors. Store and chain are replaced.
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import type { VerifyRow } from "./service";

const rows = new Map<string, VerifyRow & Record<string, unknown>>();
let chainFails = false;

vi.mock("@/lib/supabase/server", () => ({ serviceClient: () => ({}), getRequestUser: async () => null }));
vi.mock("./store-supabase", () => ({
  SupabaseVerifyStore: class {
    async findByDocId(docId: string) {
      const r = rows.get(docId);
      if (!r) return null;
      return {
        docId: r.docId,
        kind: r.kind,
        period: r.period,
        status: r.status,
        coveredUntil: r.coveredUntil,
        dataHash: r.dataHash,
        fileHash: r.fileHash,
        txHash: r.txHash,
        sealMode: r.sealMode,
        sealedAt: r.sealedAt,
        // Passed through as the store would; the verifier must still strip unknown keys.
        ...(r.publicProfile !== undefined ? { publicProfile: r.publicProfile } : {}),
      };
    }
  },
}));
vi.mock("./read-chain", () => ({
  createReadOnlyGateway: () => ({
    config: { contractAddress: "0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C" },
    async readContractSeal(docId: string) {
      if (chainFails) throw new Error("rpc https://secret-rpc.example/key-123 down");
      return docId === "TERA-AAAAAAA1" || docId === "TERA-PROFILE1"
        ? { dataHash: "a".repeat(64), fileHash: "b".repeat(64), sealedAt: 1_767_225_600n }
        : { dataHash: "0".repeat(64), fileHash: "0".repeat(64), sealedAt: 0n };
    },
  }),
}));

const { handleVerifyApi } = await import("./server");
const { PUBLIC_KEYS, PUBLIC_PROFILE_KEYS } = await import("./service");

const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
afterAll(() => vi.restoreAllMocks());

let ipCounter = 0;
const req = (ip = `10.0.0.${++ipCounter}`) => new Request("http://localhost/api/verify/x", { headers: { "x-forwarded-for": ip } });

rows.set("TERA-AAAAAAA1", {
  docId: "TERA-AAAAAAA1",
  kind: "monthly",
  period: "2026-01",
  status: "sealed",
  coveredUntil: null,
  dataHash: "a".repeat(64),
  fileHash: "b".repeat(64),
  txHash: `0x${"1".repeat(64)}`,
  sealMode: "contract",
  sealedAt: "2026-02-01T00:00:00Z",
  // Columns that exist in the database but must never reach the response:
  business_id: "11111111-1111-4111-8111-111111111111",
  business_name: "Warung Rahasia",
});
// Public profile on. Extra keys (nib, address, coordinates) simulate a store bug: they must be dropped.
rows.set("TERA-PROFILE1", {
  ...(rows.get("TERA-AAAAAAA1") as VerifyRow),
  docId: "TERA-PROFILE1",
  publicProfile: {
    businessName: "Kedai Publik Uji",
    businessType: "kuliner",
    city: "Yogyakarta",
    province: "DI Yogyakarta",
    description: "<script>alert(1)</script> kopi",
    phone: "+620000000000",
    publicEmail: "kedai@example.com",
    instagram: "kedai.uji",
    website: "javascript:alert(1)",
    hasLocation: true,
    nib: "0000000000123",
    address: "Jl. Rahasia No. 9",
    latitude: -7.7956,
    longitude: 110.3695,
  } as VerifyRow["publicProfile"],
});
rows.set("TERA-PENDING2", { ...(rows.get("TERA-AAAAAAA1") as VerifyRow), docId: "TERA-PENDING2", status: "pending", dataHash: null, fileHash: null, txHash: null, sealedAt: null });

describe("GET /api/verify/[docId]", () => {
  it("cocok: 200, hanya field yang diizinkan, tanpa data usaha atau transaksi", async () => {
    const res = await handleVerifyApi(req(), "TERA-AAAAAAA1");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("match");
    for (const key of Object.keys(body)) expect(PUBLIC_KEYS).toContain(key);
    const text = JSON.stringify(body);
    expect(text).not.toContain("Warung Rahasia");
    expect(text).not.toContain("11111111-1111-4111-8111-111111111111");
    for (const banned of ["amount", "item", "transactions", "business"]) expect(text).not.toContain(banned);
  });

  it("profil publik mati (bawaan): tidak ada kunci publicProfile, nama usaha, atau kontak", async () => {
    const body = (await (await handleVerifyApi(req(), "TERA-AAAAAAA1")).json()) as Record<string, unknown>;
    expect(body).not.toHaveProperty("publicProfile");
    const text = JSON.stringify(body).toLowerCase();
    for (const banned of ["business", "name", "email", "phone", "city", "kota", "\"address\"", "alamat", "nib", "latitude", "longitude", "publicprofile"]) {
      expect(text).not.toContain(banned);
    }
  });

  it("profil publik hidup: hanya kunci profil yang diizinkan; NIB, alamat, dan koordinat tidak pernah ada; situs non-https dibuang", async () => {
    const res = await handleVerifyApi(req(), "TERA-PROFILE1");
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown> & { publicProfile: Record<string, unknown> };
    expect(body.status).toBe("match");
    for (const key of Object.keys(body)) expect(PUBLIC_KEYS).toContain(key);
    for (const key of Object.keys(body.publicProfile)) expect(PUBLIC_PROFILE_KEYS).toContain(key);
    expect(body.publicProfile).toMatchObject({ businessName: "Kedai Publik Uji", city: "Yogyakarta", province: "DI Yogyakarta", hasLocation: true, website: null });
    const text = JSON.stringify(body);
    for (const banned of ["0000000000123", "Jl. Rahasia", "-7.7956", "110.3695", "nib", "\"address\"", "latitude", "longitude", "javascript:"]) {
      expect(text).not.toContain(banned);
    }
    expect(text).not.toContain("11111111-1111-4111-8111-111111111111");
  });

  it("pending: 200 tanpa hash", async () => {
    const res = await handleVerifyApi(req(), "TERA-PENDING2");
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("pending");
    expect(body).not.toHaveProperty("dataHash");
  });

  it("format salah dan tidak ada: 404 dengan isi yang sama persis", async () => {
    const bodies = [];
    for (const id of ["TERA-NOTHERE1", "tera-aaaaaaa1", "x"]) {
      const res = await handleVerifyApi(req(), id);
      expect(res.status).toBe(404);
      bodies.push(await res.text());
    }
    expect(new Set(bodies).size).toBe(1);
    expect(JSON.parse(bodies[0] as string)).toEqual({ status: "not-found" });
  });

  it("blockchain gagal: 503 tanpa galat mentah; log tanpa URL RPC", async () => {
    chainFails = true;
    try {
      const res = await handleVerifyApi(req(), "TERA-AAAAAAA1");
      // The first call above may be cached for 60 s; use a different document to force a read.
      rows.set("TERA-AAAAAAA2", { ...(rows.get("TERA-AAAAAAA1") as VerifyRow), docId: "TERA-AAAAAAA2" });
      const res2 = await handleVerifyApi(req(), "TERA-AAAAAAA2");
      expect([200, 503]).toContain(res.status);
      expect(res2.status).toBe(503);
      const text = await res2.text();
      expect(text).not.toContain("rpc");
      expect(errorSpy.mock.calls.flat().join(" ")).not.toContain("secret-rpc");
    } finally {
      chainFails = false;
    }
  });

  it("batas laju per IP: 429 setelah 30 permintaan dalam satu menit", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await handleVerifyApi(req("7.7.7.7"), "TERA-NOTHERE1")).status);
    expect(statuses.slice(0, 30).every((s) => s === 404)).toBe(true);
    expect(statuses[30]).toBe(429);
  });
});
