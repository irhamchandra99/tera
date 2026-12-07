/**
 * Dashboard (SPEC 16). Server component only to read the ALERT_* thresholds (server env, not
 * secret, not NEXT_PUBLIC); everything else happens in DashboardClient with the user's session.
 */
import { parseAlertConfig } from "@/lib/metrics/alerts";
import { DashboardClient } from "./DashboardClient";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return <DashboardClient config={parseAlertConfig(process.env)} />;
}
