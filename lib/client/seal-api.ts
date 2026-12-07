/**
 * Calls the seal route (SPEC 5, 5.2, 7) with the session's access token as a Bearer token.
 * Turns every answer into one of three plain outcomes for the page.
 */
import { T } from "@/lib/text";

export interface SealReportInfo {
  docId: string;
  status: string;
  txHash: string | null;
  period: string;
}

export type SealResult =
  | { kind: "sealed"; report: SealReportInfo; message: string }
  | { kind: "pending"; report: SealReportInfo; canResend: boolean; message: string }
  | { kind: "error"; code: string; message: string; status: number };

type FetchFn = (input: string, init: RequestInit) => Promise<Response>;

function reportInfo(value: unknown): SealReportInfo {
  const r = (value ?? {}) as Record<string, unknown>;
  return {
    docId: typeof r.docId === "string" ? r.docId : "-",
    status: typeof r.status === "string" ? r.status : "-",
    txHash: typeof r.txHash === "string" ? r.txHash : null,
    period: typeof r.period === "string" ? r.period : "-",
  };
}

/** Interprets a response from POST /api/reports/[period]/seal. */
export async function readSealResponse(res: Response): Promise<SealResult> {
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    // Not JSON (for example a platform timeout page).
  }
  if (res.status === 200 && body.status === "sealed") {
    return { kind: "sealed", report: reportInfo(body.report), message: T.reports.sealedOk };
  }
  if (res.status === 202 && body.status === "pending") {
    return {
      kind: "pending",
      report: reportInfo(body.report),
      canResend: body.canResend === true,
      message: typeof body.message === "string" ? body.message : "",
    };
  }
  const error = (body.error ?? {}) as Record<string, unknown>;
  const code = typeof error.code === "string" ? error.code : "UNKNOWN";
  if (res.status === 401) return { kind: "error", code, status: 401, message: T.reports.sessionExpired };
  const message = typeof error.message === "string" && error.message ? error.message : T.reports.unknownError;
  return { kind: "error", code, status: res.status, message };
}

/**
 * Seals (or reconciles) the monthly report of `period`. `resend` asks for
 * "Batalkan dan kirim ulang" (SPEC 5.2 step 5).
 */
export async function requestMonthlySeal(
  accessToken: string,
  period: string,
  options: { resend?: boolean; fetchFn?: FetchFn } = {},
): Promise<SealResult> {
  const fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  try {
    const res = await fetchFn(`/api/reports/${encodeURIComponent(period)}/seal`, {
      method: "POST",
      headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: options.resend ? JSON.stringify({ resend: true }) : "",
    });
    return await readSealResponse(res);
  } catch {
    return { kind: "error", code: "NETWORK", status: 0, message: T.reports.network };
  }
}
