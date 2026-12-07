/** GET /api/verify/[docId]: public verification data, allowed fields only (SPEC 6.1, 7). */
import { handleVerifyApi } from "@/lib/verify/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ docId: string }> }): Promise<Response> {
  const { docId } = await context.params;
  return handleVerifyApi(request, docId);
}
