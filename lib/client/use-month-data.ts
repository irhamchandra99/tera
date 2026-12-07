/** Transactions, lock state, and summary of one month for the signed-in business. */
import { useCallback, useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { listCashRows, listMonthTransactions, loadMonthLock, type MonthLock, type TransactionItem } from "./data";
import { periodRange, todayJakarta } from "./format";
import { buildMonthSummary, type MonthSummaryData } from "./summary";

export interface MonthData {
  loading: boolean;
  error: string | null;
  transactions: TransactionItem[];
  lock: MonthLock;
  summary: MonthSummaryData | null;
  reload: () => void;
}

export function useMonthData(businessId: string, openingCash: number, period: string): MonthData {
  // Loading is derived: the data on screen belongs to an older request until loadedKey catches up.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [lock, setLock] = useState<MonthLock>("open");
  const [summary, setSummary] = useState<MonthSummaryData | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const key = `${businessId}|${period}|${openingCash}|${tick}`;

  useEffect(() => {
    let active = true;
    const client = browserClient();
    const today = todayJakarta();
    const [, last] = periodRange(period);
    const until = today < last ? today : last;
    Promise.all([
      listMonthTransactions(client, businessId, period),
      loadMonthLock(client, businessId, period),
      listCashRows(client, businessId, until),
    ]).then(([txRes, lockRes, cashRes]) => {
      if (!active) return;
      setLoadedKey(key);
      const failed = [txRes, lockRes, cashRes].find((r) => !r.ok);
      if (failed && !failed.ok) {
        setError(failed.message);
        return;
      }
      if (!txRes.ok || !lockRes.ok || !cashRes.ok) return;
      setError(null);
      setTransactions(txRes.data);
      setLock(lockRes.data);
      setSummary(buildMonthSummary(txRes.data, cashRes.data, openingCash, period, today));
    });
    return () => {
      active = false;
    };
  }, [businessId, openingCash, period, key]);

  return { loading: loadedKey !== key, error, transactions, lock, summary, reload };
}
