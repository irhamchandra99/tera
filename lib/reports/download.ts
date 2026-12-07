/**
 * GET /api/reports/[period]/pdf: the stored report PDF for its owner (SPEC 7, CLAUDE.md rule 3).
 * The PDF is read from the private Storage bucket as stored at seal time; it is never rebuilt.
 * Only a signed-in owner gets a sealed report of their own business. Every other case gets the
 * same 404 answer, so the route never reveals whether someone else's report exists.
 */
import { PERIOD_REGEX, YEAR_REGEX } from "@/lib/seal/rules";
import type { Business, Report } from "@/lib/seal/types";
import { T } from "@/lib/text";

export interface DownloadDeps {
  getUser(request: Request): Promise<{ id: string } | null>;
  findBusinessByOwner(ownerId: string): Promise<Business | null>;
  getReport(businessId: string, period: string): Promise<Report | null>;
  /** Bytes of a file in the private `reports` bucket. */
  readFile(path: string): Promise<Uint8Array>;
  log?: (message: string) => void;
}

function json(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status, headers: { "cache-control": "no-store" } });
}

const notAvailable = () => json(404, "NOT_AVAILABLE", T.reports.pdfNotAvailable);

export async function handlePdfDownload(request: Request, period: string, deps: DownloadDeps): Promise<Response> {
  let user: { id: string } | null = null;
  try {
    user = await deps.getUser(request);
  } catch {
    user = null;
  }
  if (!user) return json(401, "UNAUTHORIZED", T.reports.sessionExpired);
  if (!PERIOD_REGEX.test(period) && !YEAR_REGEX.test(period)) return notAvailable();

  try {
    // The business is always the caller's own; nothing from the request selects it.
    const business = await deps.findBusinessByOwner(user.id);
    if (!business) return notAvailable();
    const report = await deps.getReport(business.id, period);
    if (!report || report.status !== "sealed" || !report.filePath) return notAvailable();
    const bytes = await deps.readFile(report.filePath);
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${report.docId}.pdf"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    deps.log?.("unduh PDF gagal");
    return notAvailable();
  }
}
