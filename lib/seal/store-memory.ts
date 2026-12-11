/**
 * In-memory SealStore and ReportFiles for tests. Mirrors the database rules the seal flow
 * relies on: unique doc_id, unique (business_id, period), sealed periods are final,
 * audit_logs append-only.
 */
import { randomUUID } from "node:crypto";
import type { DailyHash, LedgerRow } from "@/lib/hash";
import { createMemoryLock, type SendLock } from "@/lib/chain/gateway";
import {
  ReportConflictError,
  auditPayload,
  type Business,
  type NewPendingReport,
  type Report,
  type ReportFiles,
  type SealStore,
  type SentReport,
} from "./types";

export interface MemoryTransaction extends LedgerRow {
  business_id: string;
  period: string;
}

export interface MemoryAudit {
  businessId: string;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string;
  after: Record<string, unknown>;
}

export class MemorySealStore implements SealStore {
  businesses: Business[] = [];
  transactions: MemoryTransaction[] = [];
  reports: Report[] = [];
  periods = new Map<string, { status: "open" | "sealed"; sealedAt: Date | null }>();
  dailyHashes = new Map<string, { period: string; hash: string; prev: string }>();
  audit: MemoryAudit[] = [];
  /** Test hook: runs before each read of transactions (simulates a concurrent writer). */
  onListTransactions: ((businessId: string, prefix: string) => void) | null = null;
  private locks = new Map<string, SendLock>();

  async findBusinessByOwner(ownerId: string): Promise<Business | null> {
    const b = this.businesses.find((x) => x.ownerId === ownerId);
    return b ? { ...b, profile: b.profile ? { ...b.profile } : undefined } : null;
  }

  withPeriodLock<T>(businessId: string, period: string, fn: () => Promise<T>): Promise<T> {
    const key = `${businessId}|${period}`;
    let lock = this.locks.get(key);
    if (!lock) {
      lock = createMemoryLock();
      this.locks.set(key, lock);
    }
    return lock(fn);
  }

  async getReport(businessId: string, period: string): Promise<Report | null> {
    const r = this.reports.find((x) => x.businessId === businessId && x.period === period);
    return r ? { ...r } : null;
  }

  async listMonthlyReports(businessId: string, year: string): Promise<Report[]> {
    return this.reports
      .filter((r) => r.businessId === businessId && r.kind === "monthly" && r.period.startsWith(`${year}-`))
      .map((r) => ({ ...r }));
  }

  async docIdExists(docId: string): Promise<boolean> {
    return this.reports.some((r) => r.docId === docId);
  }

  async getPeriodStatus(businessId: string, period: string): Promise<"open" | "sealed" | null> {
    return this.periods.get(`${businessId}|${period}`)?.status ?? null;
  }

  async listConfirmedTransactions(businessId: string, prefix: string): Promise<LedgerRow[]> {
    this.onListTransactions?.(businessId, prefix);
    return this.transactions
      .filter((t) => t.business_id === businessId && t.period.startsWith(prefix) && t.status === "confirmed")
      .map((t) => ({ ...t }));
  }

  async cashFlowBefore(businessId: string, date: string): Promise<number> {
    let flow = 0;
    for (const t of this.transactions) {
      if (t.business_id !== businessId || t.status !== "confirmed" || t.trx_date >= date) continue;
      flow += t.type === "in" ? t.amount : -t.amount;
    }
    return flow;
  }

  async saveDailyHashes(businessId: string, period: string, daily: readonly DailyHash[]): Promise<void> {
    for (const d of daily) {
      this.dailyHashes.set(`${businessId}|${d.date}`, { period, hash: d.hash, prev: d.prev });
    }
  }

  async insertPendingReport(input: NewPendingReport): Promise<Report> {
    if (this.reports.some((r) => r.docId === input.docId)) throw new ReportConflictError("doc_id");
    if (this.reports.some((r) => r.businessId === input.businessId && r.period === input.period)) {
      throw new ReportConflictError("period");
    }
    const report: Report = {
      ...input,
      id: randomUUID(),
      dataHash: null,
      fileHash: null,
      filePath: null,
      txHash: null,
      status: "pending",
      sealedAt: null,
    };
    this.reports.push(report);
    return { ...report };
  }

  /**
   * Adds a transaction the way a client write would: refused while the period is sealed or
   * has a pending monthly report (trigger tera_transactions_guard, SPEC 4.1).
   */
  writeTransaction(row: MemoryTransaction): void {
    if (this.periods.get(`${row.business_id}|${row.period}`)?.status === "sealed") {
      throw new Error("TERA_PERIOD_SEALED");
    }
    if (this.reports.some((r) => r.businessId === row.business_id && r.kind === "monthly" && r.period === row.period && r.status === "pending")) {
      throw new Error("TERA_PERIOD_PENDING");
    }
    this.transactions.push(row);
  }

  private pendingRow(reportId: string): Report {
    const r = this.reports.find((x) => x.id === reportId && x.status === "pending");
    if (!r) throw new Error("Laporan pending tidak ditemukan.");
    return r;
  }

  async setPendingContent(reportId: string, dataHash: string, fileHash: string, filePath: string): Promise<void> {
    const r = this.pendingRow(reportId);
    if (r.dataHash !== null) throw new Error("Isi laporan pending sudah diisi.");
    r.dataHash = dataHash;
    r.fileHash = fileHash;
    r.filePath = filePath;
  }

  async updatePendingTx(reportId: string, txHash: `0x${string}`, submittedAt: Date): Promise<void> {
    const r = this.pendingRow(reportId);
    if (r.dataHash === null) throw new Error("tx_hash butuh hash laporan.");
    r.txHash = txHash;
    r.submittedAt = submittedAt;
  }

  async finalizeReport(report: SentReport, actorId: string | null, sealedAt: Date): Promise<boolean> {
    const r = this.reports.find((x) => x.id === report.id && x.status === "pending");
    if (!r) return false;
    if (r.txHash === null || r.dataHash === null) throw new Error("Laporan tersegel wajib punya tx_hash dan hash.");
    r.status = "sealed";
    r.sealedAt = sealedAt;
    if (r.kind === "monthly") {
      const key = `${r.businessId}|${r.period}`;
      const p = this.periods.get(key);
      if (!p || p.status === "open") this.periods.set(key, { status: "sealed", sealedAt });
    }
    this.audit.push({
      businessId: r.businessId,
      actorId,
      action: r.kind === "monthly" ? "period_seal" : "year_seal",
      entity: "reports",
      entityId: r.id,
      after: { ...auditPayload(r), status: "sealed" },
    });
    return true;
  }

  async deletePendingReport(reportId: string): Promise<void> {
    this.reports = this.reports.filter((r) => !(r.id === reportId && r.status === "pending"));
  }
}

export class MemoryReportFiles implements ReportFiles {
  files = new Map<string, Uint8Array>();
  async upload(path: string, bytes: Uint8Array): Promise<void> {
    if (this.files.has(path)) throw new Error("File sudah ada.");
    this.files.set(path, bytes);
  }
  async remove(path: string): Promise<void> {
    this.files.delete(path);
  }
}
