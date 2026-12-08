import { describe, expect, it } from "vitest";
import { T } from "@/lib/text";
import { requestDataCheck } from "./data-check-api";

const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });

describe("panggilan cek data pemilik", () => {
  it("memetakan hasil ke pesan", async () => {
    expect(await requestDataCheck("t", "2026-01", reply(200, { status: "match" }))).toEqual({ kind: "match", message: T.reports.dataMatch });
    expect(await requestDataCheck("t", "2026-01", reply(200, { status: "mismatch" }))).toEqual({ kind: "mismatch", message: T.reports.dataMismatch });
    expect((await requestDataCheck("t", "2026-01", reply(401, {}))).message).toBe(T.reports.sessionExpired);
    expect(await requestDataCheck("t", "2026-01", reply(200, { status: "legacy-rules", docId: "TERA-4LQTAX4Z" }))).toEqual({
      kind: "legacy-rules",
      message: T.reports.dataLegacyRules,
    });
    expect(T.reports.dataLegacyRules).toBe(
      "Laporan ini disegel dengan aturan lama (versi 3.0), pemeriksaan data tidak didukung. Pemeriksaan PDF tetap berlaku.",
    );
    const offline = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect(await requestDataCheck("t", "2026-01", offline)).toEqual({ kind: "error", message: T.reports.network });
  });

  it("mengirim Bearer token ke route yang benar", async () => {
    let seen: { url: string; auth: string } | null = null;
    await requestDataCheck("tok", "2026-02", async (url, init) => {
      seen = { url, auth: (init.headers as Record<string, string>).authorization ?? "" };
      return new Response(JSON.stringify({ status: "match" }));
    });
    expect(seen).toEqual({ url: "/api/reports/2026-02/verify-data", auth: "Bearer tok" });
  });
});
