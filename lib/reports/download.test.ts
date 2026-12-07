import { describe, expect, it } from "vitest";
import type { Business, Report } from "@/lib/seal/types";
import { handlePdfDownload, type DownloadDeps } from "./download";

const A: Business = { id: "biz-a", ownerId: "user-a", name: "A" };
const B: Business = { id: "biz-b", ownerId: "user-b", name: "B" };
const PDF = new TextEncoder().encode("%PDF-1.7 contoh");

function report(businessId: string, period: string, status: "sealed" | "pending"): Report {
  return {
    id: `${businessId}-${period}`,
    docId: "TERA-DLTEST01",
    businessId,
    kind: "monthly",
    period,
    coveredUntil: null,
    dataHash: "a".repeat(64),
    fileHash: "b".repeat(64),
    filePath: `${businessId}/TERA-DLTEST01.pdf`,
    txHash: status === "sealed" ? `0x${"1".repeat(64)}` : null,
    submittedAt: new Date(),
    sealMode: "contract",
    status,
    sealedAt: status === "sealed" ? new Date() : null,
  };
}

const reports = [report("biz-a", "2026-01", "sealed"), report("biz-a", "2026-02", "pending")];

function deps(over: Partial<DownloadDeps> = {}): DownloadDeps {
  return {
    getUser: async (req) => {
      const token = req.headers.get("authorization")?.replace("Bearer ", "");
      return token === "tok-a" ? { id: "user-a" } : token === "tok-b" ? { id: "user-b" } : token === "tok-c" ? { id: "user-c" } : null;
    },
    findBusinessByOwner: async (owner) => [A, B].find((b) => b.ownerId === owner) ?? null,
    getReport: async (biz, period) => reports.find((r) => r.businessId === biz && r.period === period) ?? null,
    readFile: async () => PDF,
    ...over,
  };
}

const req = (token?: string) => new Request("http://localhost/api/reports/x/pdf", { headers: token ? { authorization: `Bearer ${token}` } : {} });

describe("GET /api/reports/[period]/pdf", () => {
  it("tanpa login: 401", async () => {
    expect((await handlePdfDownload(req(), "2026-01", deps())).status).toBe(401);
    expect((await handlePdfDownload(req("palsu"), "2026-01", deps())).status).toBe(401);
  });

  it("milik sendiri yang sealed: 200, PDF sebagai unduhan", async () => {
    const res = await handlePdfDownload(req("tok-a"), "2026-01", deps());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="TERA-DLTEST01.pdf"');
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PDF);
  });

  it("pending, milik orang lain, tanpa usaha, periode salah, dan Storage gagal: 404 dengan isi yang sama", async () => {
    const answers = await Promise.all([
      handlePdfDownload(req("tok-a"), "2026-02", deps()), // pending
      handlePdfDownload(req("tok-b"), "2026-01", deps()), // A's period, B asks: B's business has none
      handlePdfDownload(req("tok-c"), "2026-01", deps()), // no business
      handlePdfDownload(req("tok-a"), "2026-13", deps()),
      handlePdfDownload(req("tok-a"), "2026-03", deps()), // not sealed yet
      handlePdfDownload(req("tok-a"), "2026-01", deps({ readFile: async () => Promise.reject(new Error("storage down")) })),
    ]);
    const bodies = await Promise.all(answers.map((r) => r.text()));
    answers.forEach((r) => expect(r.status).toBe(404));
    expect(new Set(bodies).size).toBe(1);
  });
});
