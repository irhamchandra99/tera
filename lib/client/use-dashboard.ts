/** Loads confirmed transactions once and builds the dashboard for the selected month. */
import { useEffect, useMemo, useState } from "react";
import type { AlertConfig } from "@/lib/metrics/alerts";
import { browserClient } from "@/lib/supabase/browser";
import { buildDashboard, type DashboardData } from "./dashboard";
import { listConfirmedForMetrics, type MetricRowItem } from "./data";
import { todayJakarta } from "./format";

export function useDashboard(businessId: string, openingCash: number, period: string, config: AlertConfig) {
  const [rows, setRows] = useState<MetricRowItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [today] = useState(() => todayJakarta());

  useEffect(() => {
    let active = true;
    listConfirmedForMetrics(browserClient(), businessId, today).then((res) => {
      if (!active) return;
      if (res.ok) {
        setRows(res.data);
        setError(null);
      } else {
        setError(res.message);
      }
    });
    return () => {
      active = false;
    };
  }, [businessId, today]);

  const data: DashboardData | null = useMemo(
    () => (rows ? buildDashboard(rows, openingCash, period, today, config) : null),
    [rows, openingCash, period, today, config],
  );
  return { loading: rows === null && error === null, error, data };
}
