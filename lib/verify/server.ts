/**
 * Runtime wiring for verification (server only): the public page /v/[docId], the public
 * GET /api/verify/[docId], and the owner data check GET /api/reports/[period]/verify-data.
 * Uses the service role only on the server and never loads PLATFORM_PRIVATE_KEY.
 */
import { describeError } from "@/lib/chain/errors";
import type { ChainGateway } from "@/lib/chain/gateway";
import { PgSealStore } from "@/lib/seal/store-pg";
import { getRequestUser, serviceClient } from "@/lib/supabase/server";
import { T } from "@/lib/text";
import { checkMonthlyData } from "./owner-check";
import { clientIp, createRateLimiter } from "./rate-limit";
import { createReadOnlyGateway } from "./read-chain";
import { NOT_FOUND, PublicVerifier, type PublicVerification } from "./service";
import { SupabaseVerifyStore } from "./store-supabase";

export type PublicAnswer = PublicVerification | { status: "rate-limited" };

/** 30 public verification requests per minute per IP (per server instance). */
const publicLimiter = createRateLimiter(30, 60_000);

let verifier: PublicVerifier | null = null;
let chain: ChainGateway | null = null;

function secrets(): string[] {
  return [process.env.SEPOLIA_RPC_URL ?? "", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", process.env.DATABASE_URL ?? ""].filter(
    (s) => s.length >= 8,
  );
}

function log(message: string, error?: unknown) {
  console.error(`[tera:verify] ${message}${error ? `: ${describeError(error, secrets())}` : ""}`);
}

function readChain(): ChainGateway {
  chain ??= createReadOnlyGateway(process.env);
  return chain;
}

function getVerifier(): PublicVerifier {
  verifier ??= new PublicVerifier({
    store: new SupabaseVerifyStore(serviceClient()),
    chain: readChain(),
    onError: (message) => log(message),
  });
  return verifier;
}

/** Shared by the page and the API: rate limit, then verify. Never throws. */
export async function getPublicVerification(docId: string, headers: Headers): Promise<PublicAnswer> {
  if (!publicLimiter.check(clientIp(headers))) return { status: "rate-limited" };
  let v: PublicVerifier;
  try {
    v = getVerifier();
  } catch (error) {
    log("konfigurasi verifikasi belum benar", error);
    return { status: "unavailable" };
  }
  try {
    return await v.verify(docId);
  } catch (error) {
    log("verifikasi gagal", error);
    return { status: "unavailable" };
  }
}

const HTTP_STATUS: Record<PublicAnswer["status"], number> = {
  match: 200,
  mismatch: 200,
  pending: 200,
  "not-found": 404,
  unavailable: 503,
  "rate-limited": 429,
};

/** GET /api/verify/[docId] (SPEC 7): public JSON with allowed fields only. */
export async function handleVerifyApi(request: Request, docId: string): Promise<Response> {
  const answer = await getPublicVerification(docId, request.headers);
  const body = answer.status === "not-found" ? NOT_FOUND : answer;
  return Response.json(body, { status: HTTP_STATUS[answer.status], headers: { "cache-control": "no-store" } });
}

/** GET /api/reports/[period]/verify-data: owner only, recomputes dataHash from the database. */
export async function handleDataCheck(request: Request, period: string): Promise<Response> {
  const fail = (status: number, code: string, message: string) =>
    Response.json({ error: { code, message } }, { status, headers: { "cache-control": "no-store" } });
  try {
    const user = await getRequestUser(request).catch(() => null);
    if (!user) return fail(401, "UNAUTHORIZED", T.reports.sessionExpired);
    const store = new PgSealStore();
    // The business is always the caller's own; nothing from the request selects it.
    const business = await store.findBusinessByOwner(user.id);
    if (!business) return fail(404, "BUSINESS_NOT_FOUND", T.common.noBusiness);
    const result = await checkMonthlyData({ store, chain: readChain() }, business.id, period);
    return Response.json(result, { status: 200, headers: { "cache-control": "no-store" } });
  } catch (error) {
    log("cek data gagal", error);
    return fail(500, "INTERNAL", T.reports.unknownError);
  }
}
