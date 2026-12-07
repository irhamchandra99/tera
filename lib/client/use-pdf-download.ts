/** "Unduh PDF" state for the reports page. */
import { useState } from "react";
import { T } from "@/lib/text";
import { fetchReportPdf, saveBlob } from "./pdf-download";
import { getAccessToken } from "./use-session";

export function usePdfDownload() {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function download(period: string) {
    setDownloading(period);
    setErrors((e) => ({ ...e, [period]: "" }));
    const token = await getAccessToken();
    const res = token ? await fetchReportPdf(token, period) : ({ ok: false, message: T.reports.sessionExpired } as const);
    setDownloading(null);
    if (res.ok) saveBlob(res.blob, res.filename);
    else setErrors((e) => ({ ...e, [period]: res.message }));
  }

  return { downloading, errors, download };
}
