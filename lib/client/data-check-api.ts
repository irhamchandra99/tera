/** Calls GET /api/reports/[period]/verify-data (owner data check) with the session's Bearer token. */
import { T } from "@/lib/text";

export type DataCheckView = { kind: "match" | "mismatch" | "pending" | "not-sealed" | "unavailable" | "legacy-rules" | "error"; message: string };

type FetchFn = (input: string, init: RequestInit) => Promise<Response>;

const MESSAGES: Record<string, string> = {
  match: T.reports.dataMatch,
  mismatch: T.reports.dataMismatch,
  pending: T.reports.dataPending,
  "not-sealed": T.reports.dataNotSealed,
  unavailable: T.reports.dataUnavailable,
  "legacy-rules": T.reports.dataLegacyRules,
};

export async function requestDataCheck(accessToken: string, period: string, fetchFn?: FetchFn): Promise<DataCheckView> {
  const doFetch = fetchFn ?? ((input, init) => fetch(input, init));
  try {
    const res = await doFetch(`/api/reports/${encodeURIComponent(period)}/verify-data`, {
      method: "GET",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    const body = (await res.json().catch(() => ({}))) as { status?: string; error?: { message?: string } };
    if (res.status === 401) return { kind: "error", message: T.reports.sessionExpired };
    if (res.ok && body.status && MESSAGES[body.status]) {
      return { kind: body.status as DataCheckView["kind"], message: MESSAGES[body.status] as string };
    }
    return { kind: "error", message: body.error?.message || T.reports.unknownError };
  } catch {
    return { kind: "error", message: T.reports.network };
  }
}
