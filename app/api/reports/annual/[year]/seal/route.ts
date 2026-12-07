/** POST /api/reports/annual/[year]/seal: seal an annual report (SPEC 5.3, 7). Owner only. */
import { handleSealRequest } from "@/lib/seal/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request, context: { params: Promise<{ year: string }> }): Promise<Response> {
  const { year } = await context.params;
  return handleSealRequest(request, { kind: "annual", year });
}
