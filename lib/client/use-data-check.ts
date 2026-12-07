/** Owner data check results per period for the reports page. */
import { useState } from "react";
import { T } from "@/lib/text";
import { requestDataCheck, type DataCheckView } from "./data-check-api";
import { getAccessToken } from "./use-session";

export function useDataCheck() {
  const [results, setResults] = useState<Record<string, DataCheckView>>({});
  const [checking, setChecking] = useState<string | null>(null);

  async function check(period: string) {
    setChecking(period);
    const token = await getAccessToken();
    const view: DataCheckView = token ? await requestDataCheck(token, period) : { kind: "error", message: T.reports.sessionExpired };
    setChecking(null);
    setResults((r) => ({ ...r, [period]: view }));
  }

  return { results, checking, check };
}
