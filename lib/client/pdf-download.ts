/** Downloads the stored report PDF through GET /api/reports/[period]/pdf with the Bearer token. */
import { T } from "@/lib/text";

type FetchFn = (input: string, init: RequestInit) => Promise<Response>;

export type PdfDownloadResult = { ok: true; blob: Blob; filename: string } | { ok: false; message: string };

export async function fetchReportPdf(accessToken: string, period: string, fetchFn?: FetchFn): Promise<PdfDownloadResult> {
  const doFetch = fetchFn ?? ((input, init) => fetch(input, init));
  try {
    const res = await doFetch(`/api/reports/${encodeURIComponent(period)}/pdf`, {
      method: "GET",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 401) return { ok: false, message: T.reports.sessionExpired };
    if (!res.ok || res.headers.get("content-type") !== "application/pdf") {
      const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      return { ok: false, message: body.error?.message || T.reports.pdfDownloadFailed };
    }
    const match = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "");
    return { ok: true, blob: await res.blob(), filename: match?.[1] ?? `laporan-${period}.pdf` };
  } catch {
    return { ok: false, message: T.reports.network };
  }
}

/** Saves a blob as a file in the browser. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
