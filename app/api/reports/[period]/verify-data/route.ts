/** GET /api/reports/[period]/verify-data: owner recomputes dataHash and compares with the chain. */
import { handleDataCheck } from "@/lib/verify/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ period: string }> }): Promise<Response> {
  const { period } = await context.params;
  return handleDataCheck(request, period);
}
