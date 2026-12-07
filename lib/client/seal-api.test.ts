import { describe, expect, it } from "vitest";
import { T } from "@/lib/text";
import { requestMonthlySeal } from "./seal-api";

function fakeFetch(status: number, body: unknown, calls: { url: string; init: RequestInit }[] = []) {
  return async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}

const report = { docId: "TERA-AB12CD34", status: "sealed", txHash: `0x${"1".repeat(64)}`, period: "2026-01" };

describe("panggilan route segel", () => {
  it("mengirim Bearer token dan isi resend", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    await requestMonthlySeal("tok", "2026-01", { resend: true, fetchFn: fakeFetch(200, { status: "sealed", report }, calls) });
    expect(calls[0]?.url).toBe("/api/reports/2026-01/seal");
    expect((calls[0]?.init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(calls[0]?.init.body).toBe('{"resend":true}');
  });

  it("200 sealed, 202 pending dengan canResend, dan galat dengan pesan server", async () => {
    expect(await requestMonthlySeal("t", "2026-01", { fetchFn: fakeFetch(200, { status: "sealed", report }) })).toMatchObject({
      kind: "sealed",
      report: { docId: "TERA-AB12CD34" },
    });
    expect(
      await requestMonthlySeal("t", "2026-01", {
        fetchFn: fakeFetch(202, { status: "pending", report: { ...report, status: "pending" }, canResend: true, message: "menunggu" }),
      }),
    ).toMatchObject({ kind: "pending", canResend: true, message: "menunggu" });
    expect(
      await requestMonthlySeal("t", "2026-12", {
        fetchFn: fakeFetch(422, { error: { code: "PERIOD_NOT_ENDED", message: "Periode Desember 2026 belum berakhir." } }),
      }),
    ).toEqual({ kind: "error", code: "PERIOD_NOT_ENDED", status: 422, message: "Periode Desember 2026 belum berakhir." });
  });

  it("401 menjadi pesan sesi berakhir; jaringan putus menjadi pesan jaringan", async () => {
    expect(await requestMonthlySeal("t", "2026-01", { fetchFn: fakeFetch(401, { error: { code: "UNAUTHORIZED", message: "x" } }) })).toMatchObject({
      kind: "error",
      message: T.reports.sessionExpired,
    });
    const offline = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect(await requestMonthlySeal("t", "2026-01", { fetchFn: offline })).toMatchObject({ kind: "error", code: "NETWORK", message: T.reports.network });
  });
});
