/**
 * Owner data check (Tahap 7): recompute the monthly dataHash from the database (SPEC 3.1-3.3,
 * with the report's own covered_until) and compare it with the blockchain and the stored hash.
 * Monthly reports only; annual reports are not checked here yet.
 */
import type { ChainGateway } from "@/lib/chain/gateway";
import { monthlyDataHash } from "@/lib/hash";
import { PERIOD_REGEX } from "@/lib/seal/rules";
import type { SealStore } from "@/lib/seal/types";

export type DataCheckStatus = "match" | "mismatch" | "pending" | "not-sealed" | "unavailable";

export interface DataCheckResult {
  status: DataCheckStatus;
  docId?: string;
  /** Recomputed from the current database rows. */
  recomputed?: string;
  /** dataHash recorded on chain (null when the chain holds nothing). */
  onChain?: string | null;
}

export async function checkMonthlyData(
  deps: { store: Pick<SealStore, "getReport" | "listConfirmedTransactions">; chain: ChainGateway },
  businessId: string,
  period: string,
): Promise<DataCheckResult> {
  if (!PERIOD_REGEX.test(period)) return { status: "not-sealed" };
  const report = await deps.store.getReport(businessId, period);
  if (!report || report.kind !== "monthly") return { status: "not-sealed" };
  if (report.status !== "sealed" || !report.dataHash) return { status: "pending", docId: report.docId };

  const rows = await deps.store.listConfirmedTransactions(businessId, period);
  const { dataHash: recomputed } = await monthlyDataHash({
    businessId,
    period,
    transactions: rows,
    coveredUntil: report.coveredUntil,
  });

  let onChain: string | null;
  try {
    if (report.sealMode === "contract") {
      const seal = await deps.chain.readContractSeal(report.docId);
      onChain = seal.sealedAt === 0n ? null : seal.dataHash;
    } else {
      const read = report.txHash ? await deps.chain.readTxDataSeal(report.txHash) : { status: "not-found" as const };
      onChain = read.status === "ok" ? read.dataHash : null;
    }
  } catch {
    return { status: "unavailable", docId: report.docId, recomputed };
  }
  const match = onChain !== null && onChain === recomputed && report.dataHash === recomputed;
  return { status: match ? "match" : "mismatch", docId: report.docId, recomputed, onChain };
}
