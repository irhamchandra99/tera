/**
 * Owner data check (Tahap 7): recompute the monthly dataHash from the database (SPEC 3.1-3.3,
 * with the report's own covered_until) and compare it with the blockchain and the stored hash.
 * Monthly reports only; annual reports are not checked here yet.
 */
import type { ChainGateway } from "@/lib/chain/gateway";
import { HashInputError, monthlyDataHash } from "@/lib/hash";
import { PERIOD_REGEX } from "@/lib/seal/rules";
import type { SealStore } from "@/lib/seal/types";

export type DataCheckStatus = "match" | "mismatch" | "pending" | "not-sealed" | "unavailable" | "legacy-rules";

/**
 * Hash rules 4.0 (SPEC 3.0: `category` in the canonical transaction) took effect when migration
 * 0009 was applied to the project database on 2026-12-08 10:21 UTC. A report sealed before this
 * instant was hashed under rules 3.0, which are no longer supported (SPEC 13): its dataHash
 * cannot be recomputed, so the check answers "legacy-rules" instead of a false mismatch.
 * Every such report was sealed on 7 Dec 2026 (TERA-4LQTAX4Z and one other).
 */
export const HASH_RULES_V4_SINCE = new Date("2026-12-08T10:21:00.000Z");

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
  const sealedAt = report.sealedAt ?? report.submittedAt;
  if (sealedAt.getTime() < HASH_RULES_V4_SINCE.getTime()) return { status: "legacy-rules", docId: report.docId };

  const rows = await deps.store.listConfirmedTransactions(businessId, period);
  let recomputed: string;
  try {
    ({ dataHash: recomputed } = await monthlyDataHash({
      businessId,
      period,
      transactions: rows,
      coveredUntil: report.coveredUntil,
    }));
  } catch (error) {
    // A report sealed under rules 4.0 always had valid rows; rows that no longer hash (for
    // example an expense whose category was removed by an edit that bypassed the lock) mean the
    // data changed after sealing.
    if (error instanceof HashInputError) return { status: "mismatch", docId: report.docId };
    throw error;
  }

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
