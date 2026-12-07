/** Report list and seal actions for the reports page. */
import { useCallback, useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { T } from "@/lib/text";
import { listReports, type ReportItem } from "./data";
import { requestMonthlySeal, type SealResult } from "./seal-api";
import { getAccessToken } from "./use-session";

export function useReports(businessId: string) {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyPeriod, setBusyPeriod] = useState<string | null>(null);
  const [result, setResult] = useState<SealResult | null>(null);
  /** Periods whose pending report may be resent (the server said canResend). */
  const [resendable, setResendable] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const key = `${businessId}|${tick}`;
  // First load only shows "loading"; later reloads keep the old list on screen.
  const loading = loadedKey === null;

  useEffect(() => {
    let active = true;
    listReports(browserClient(), businessId).then((res) => {
      if (!active) return;
      setLoadedKey(key);
      if (res.ok) {
        setReports(res.data);
        setLoadError(null);
      } else {
        setLoadError(res.message);
      }
    });
    return () => {
      active = false;
    };
  }, [businessId, key]);

  async function run(period: string, resend: boolean) {
    setBusyPeriod(period);
    setResult(null);
    const token = await getAccessToken();
    const res: SealResult = token
      ? await requestMonthlySeal(token, period, { resend })
      : { kind: "error", code: "UNAUTHORIZED", status: 401, message: T.reports.sessionExpired };
    setBusyPeriod(null);
    setResult(res);
    setResendable((list) => {
      const others = list.filter((p) => p !== period);
      return res.kind === "pending" && res.canResend ? [...others, period] : others;
    });
    reload();
  }

  return {
    reports,
    loading,
    loadError,
    busyPeriod,
    result,
    resendable,
    /** Seal the month, or reconcile it when a pending report exists (SPEC 5, 5.2). */
    seal: (period: string) => run(period, false),
    /** "Kirim ulang" (SPEC 5.2 step 5). */
    resend: (period: string) => run(period, true),
    reload,
  };
}
