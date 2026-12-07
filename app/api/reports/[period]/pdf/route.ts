/** GET /api/reports/[period]/pdf: download the stored PDF of one's own sealed report. */
import { handlePdfDownload } from "@/lib/reports/download";
import { productionDownloadDeps } from "@/lib/reports/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ period: string }> }): Promise<Response> {
  const { period } = await context.params;
  return handlePdfDownload(request, period, productionDownloadDeps());
}
