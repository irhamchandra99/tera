import { describe, expect, it } from "vitest";
import { T } from "@/lib/text";
import { fetchReportPdf } from "./pdf-download";

describe("unduh PDF dari klien", () => {
  it("berhasil: blob dan nama file dari header; Bearer terkirim", async () => {
    let auth = "";
    const res = await fetchReportPdf("tok", "2026-01", async (_url, init) => {
      auth = (init.headers as Record<string, string>).authorization ?? "";
      return new Response(new Uint8Array([37, 80, 68, 70]), {
        headers: { "content-type": "application/pdf", "content-disposition": 'attachment; filename="TERA-AB12CD34.pdf"' },
      });
    });
    expect(auth).toBe("Bearer tok");
    expect(res.ok && res.filename).toBe("TERA-AB12CD34.pdf");
  });

  it("gagal: pesan server, sesi berakhir, jaringan", async () => {
    const notFound = await fetchReportPdf("t", "2026-01", async () =>
      Response.json({ error: { code: "NOT_AVAILABLE", message: T.reports.pdfNotAvailable } }, { status: 404 }),
    );
    expect(notFound).toEqual({ ok: false, message: T.reports.pdfNotAvailable });
    expect(await fetchReportPdf("t", "2026-01", async () => new Response("", { status: 401 }))).toEqual({ ok: false, message: T.reports.sessionExpired });
    expect(
      await fetchReportPdf("t", "2026-01", async () => {
        throw new TypeError("Failed to fetch");
      }),
    ).toEqual({ ok: false, message: T.reports.network });
  });
});
