/** POST /api/reports/[period]/seal: seal a monthly report (SPEC 5, 7). Owner only. */
import { handleSealRequest } from "@/lib/seal/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Room for the receipt wait (SEAL_RECEIPT_TIMEOUT_SECONDS) plus PDF, upload, and database work.
export const maxDuration = 300;

export async function POST(request: Request, context: { params: Promise<{ period: string }> }): Promise<Response> {
  const { period } = await context.params;
  return handleSealRequest(request, { kind: "monthly", period });
}
