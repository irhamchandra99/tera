/**
 * Storage contracts for the seal flow (SPEC 5). Implemented by the Postgres store
 * (production) and the in-memory store (tests).
 */
import type { SealMode } from "@/lib/chain/config";
import type { DailyHash, LedgerRow } from "@/lib/hash";

export type ReportKind = "monthly" | "annual";

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  /** businesses.opening_cash (SPEC 16.2); display only, never hashed. Missing means 0. */
  openingCash?: number;
  /**
   * Profile fields printed in the monthly PDF (migration 0010, TASKS langkah B3), read at seal
   * time. Display only, never hashed. NIB and coordinates are deliberately not part of this type.
   */
  profile?: BusinessPdfProfile;
}

export interface BusinessPdfProfile {
  businessType: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  phone: string | null;
  publicEmail: string | null;
  instagram: string | null;
  website: string | null;
}

/**
 * A reports row. While `pending`, the hashes, file path, and tx hash are filled in as the
 * flow proceeds (migration 0007): row first, then hashes + PDF, then tx hash.
 */
export interface Report {
  id: string;
  docId: string;
  businessId: string;
  kind: ReportKind;
  period: string;
  coveredUntil: string | null;
  dataHash: string | null;
  fileHash: string | null;
  filePath: string | null;
  txHash: `0x${string}` | null;
  /** Row creation, then the time of the last send (SPEC 5.2). */
  submittedAt: Date;
  sealMode: SealMode;
  status: "pending" | "sealed";
  sealedAt: Date | null;
}

/** A report whose hashes and PDF are stored (it may have been sent). */
export type PreparedReport = Report & { dataHash: string; fileHash: string; filePath: string };
/** A report whose transaction hash is known. */
export type SentReport = PreparedReport & { txHash: `0x${string}` };

export function isPrepared(r: Report): r is PreparedReport {
  return r.dataHash !== null && r.fileHash !== null && r.filePath !== null;
}

export function isSent(r: Report): r is SentReport {
  return isPrepared(r) && r.txHash !== null;
}

export interface NewPendingReport {
  docId: string;
  businessId: string;
  kind: ReportKind;
  period: string;
  coveredUntil: string | null;
  sealMode: SealMode;
  submittedAt: Date;
}

/** Thrown by insertPendingReport when doc_id or (business_id, period) already exists. */
export class ReportConflictError extends Error {
  readonly field: "doc_id" | "period";
  constructor(field: "doc_id" | "period") {
    super(field === "doc_id" ? "doc_id sudah dipakai." : "Periode ini sudah punya laporan.");
    this.name = "ReportConflictError";
    this.field = field;
  }
}

export interface SealStore {
  findBusinessByOwner(ownerId: string): Promise<Business | null>;
  /**
   * Runs fn while holding an exclusive lock for (businessId, period), across server instances
   * (SPEC 5 step 2). The unique constraint on reports stays the final guard.
   */
  withPeriodLock<T>(businessId: string, period: string, fn: () => Promise<T>): Promise<T>;
  getReport(businessId: string, period: string): Promise<Report | null>;
  /** Monthly reports whose period is in the given year. */
  listMonthlyReports(businessId: string, year: string): Promise<Report[]>;
  docIdExists(docId: string): Promise<boolean>;
  getPeriodStatus(businessId: string, period: string): Promise<"open" | "sealed" | null>;
  /** Confirmed transactions whose period starts with `prefix` ("YYYY-MM" or "YYYY-"). */
  listConfirmedTransactions(businessId: string, prefix: string): Promise<LedgerRow[]>;
  saveDailyHashes(businessId: string, period: string, daily: readonly DailyHash[]): Promise<void>;
  /**
   * Cash flow (pemasukan - pengeluaran - prive) of all confirmed transactions dated before
   * `date` (YYYY-MM-DD), for the opening balance printed in the PDF (SPEC 16.2).
   */
  cashFlowBefore(businessId: string, date: string): Promise<number>;
  /**
   * Inserts the pending row before anything is sent. For a monthly report the row locks the
   * period at once; the insert waits for transaction writes already in flight (migration 0007).
   */
  insertPendingReport(report: NewPendingReport): Promise<Report>;
  /** Stores the hashes and PDF path of a pending report, once. */
  setPendingContent(reportId: string, dataHash: string, fileHash: string, filePath: string): Promise<void>;
  updatePendingTx(reportId: string, txHash: `0x${string}`, submittedAt: Date): Promise<void>;
  /**
   * SPEC 5 step 9 in one database transaction: report sealed, period sealed (monthly only),
   * audit_logs period_seal or year_seal. Returns false if the report was no longer pending.
   */
  finalizeReport(report: SentReport, actorId: string | null, sealedAt: Date): Promise<boolean>;
  /** Deletes a pending report (SPEC 5 step 10). Never deletes a sealed one. */
  deletePendingReport(reportId: string): Promise<void>;
}

/** Fields written to audit_logs.after for period_seal and year_seal. Hashes only, no business data. */
export function auditPayload(r: Report): Record<string, unknown> {
  return {
    doc_id: r.docId,
    kind: r.kind,
    period: r.period,
    covered_until: r.coveredUntil,
    data_hash: r.dataHash,
    file_hash: r.fileHash,
    tx_hash: r.txHash,
    seal_mode: r.sealMode,
  };
}

/** Private Storage for report PDFs (bucket `reports`). */
export interface ReportFiles {
  upload(path: string, bytes: Uint8Array): Promise<void>;
  remove(path: string): Promise<void>;
}
