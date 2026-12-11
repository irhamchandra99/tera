/**
 * Seal flow (SPEC 5, 5.2, 5.3), order since migration 0007:
 *  1 checks -> 2 period lock -> 3 docId -> 4 pending row (locks the period's transactions) ->
 *  5 dataHash (+ daily_hashes) and PDF -> 6 verify the data did not change -> 7 store PDF and
 *  hashes on the row -> 8 send, save tx_hash -> 9 receipt / getSeal -> 10 finalize in one DB
 *  transaction. Any failure before sending deletes the pending row and the PDF, so nothing
 *  reaches the chain for that docId. After sending, failures never roll back blindly: the
 *  chain is checked first (SPEC 5 step 8, 5.2).
 *
 * Invariant: a report becomes `sealed` only after the chain shows exactly its hashes.
 */
import { ChainError } from "@/lib/chain/errors";
import type { ChainGateway, OnChainSeal } from "@/lib/chain/gateway";
import { annualDataHash, fileHash as computeFileHash, monthlyDataHash, type DailyHash, type LedgerRow } from "@/lib/hash";
import { cashFlow } from "@/lib/metrics/cash";
import { channelSummary } from "@/lib/metrics/series";
import { periodTotals, type PeriodTotals } from "@/lib/metrics/totals";
import { buildBasicReportPdf, type MonthlyReportDetails } from "@/lib/pdf/basic";
import { assertDocId, generateDocId, InvalidDocIdError } from "./doc-id";
import { MESSAGES, SealError } from "./errors";
import {
  PERIOD_REGEX,
  YEAR_REGEX,
  annualReadiness,
  annualWindow,
  jakartaDate,
  monthlyWindow,
  periodLabel,
  uncategorizedExpenses,
} from "./rules";
import { ANVIL_CHAIN_ID, SEPOLIA_CHAIN_ID } from "@/lib/chain/config";
import type { SealSettings } from "./settings";
import {
  ReportConflictError,
  isPrepared,
  isSent,
  type Business,
  type PreparedReport,
  type Report,
  type ReportFiles,
  type SealStore,
  type SentReport,
} from "./types";

export interface ReportView {
  docId: string;
  kind: Report["kind"];
  period: string;
  coveredUntil: string | null;
  dataHash: string | null;
  fileHash: string | null;
  txHash: string | null;
  sealMode: Report["sealMode"];
  status: Report["status"];
  submittedAt: string;
  sealedAt: string | null;
}

export type SealOutcome =
  | { status: "sealed"; report: ReportView }
  | { status: "pending"; report: ReportView; canResend: boolean; message: string };

export interface SealLogger {
  error(message: string, detail?: Record<string, unknown>): void;
  warn(message: string, detail?: Record<string, unknown>): void;
}

export interface SealServiceDeps {
  store: SealStore;
  files: ReportFiles;
  chain: ChainGateway;
  settings: SealSettings;
  now?: () => Date;
  newDocId?: () => string;
  logger?: SealLogger;
}

export interface SealRequestOptions {
  /** User action "Batalkan dan kirim ulang" (SPEC 5.2 step 5). */
  resend?: boolean;
}

/** What a report seals, computed from the database while the period is locked. */
interface Computed {
  dataHash: string;
  totals: PeriodTotals;
  sample: boolean;
  daily?: DailyHash[];
  months?: { period: string; docId: string; dataHash: string }[];
  /** Monthly only: the confirmed rows that were hashed, for the full PDF (Tahap 6). */
  rows?: LedgerRow[];
}

interface NewSeal {
  business: Business;
  actorId: string | null;
  kind: Report["kind"];
  period: string;
  coveredUntil: string | null;
  compute: () => Promise<Computed>;
}

const DOC_ID_ATTEMPTS = 5;
/** Sepolia block time, for the log lookback window. */
const BLOCK_SECONDS = 12;
const MAX_LOOKBACK_BLOCKS = 500_000n;

export function toView(r: Report): ReportView {
  return {
    docId: r.docId,
    kind: r.kind,
    period: r.period,
    coveredUntil: r.coveredUntil,
    dataHash: r.dataHash,
    fileHash: r.fileHash,
    txHash: r.txHash,
    sealMode: r.sealMode,
    status: r.status,
    submittedAt: r.submittedAt.toISOString(),
    sealedAt: r.sealedAt ? r.sealedAt.toISOString() : null,
  };
}

const consoleLogger: SealLogger = {
  error: (message, detail) => console.error(`[tera:seal] ${message}`, detail ?? ""),
  warn: (message, detail) => console.warn(`[tera:seal] ${message}`, detail ?? ""),
};

function sameSeal(onChain: OnChainSeal, report: PreparedReport): boolean {
  return onChain.sealedAt !== 0n && onChain.dataHash === report.dataHash && onChain.fileHash === report.fileHash;
}

function periodName(kind: Report["kind"], period: string): string {
  return kind === "monthly" ? `Periode ${periodLabel(period)}` : `Tahun ${period}`;
}

export class SealService {
  private readonly store: SealStore;
  private readonly files: ReportFiles;
  private readonly chain: ChainGateway;
  private readonly settings: SealSettings;
  private readonly now: () => Date;
  private readonly newDocId: () => string;
  private readonly log: SealLogger;

  constructor(deps: SealServiceDeps) {
    this.store = deps.store;
    this.files = deps.files;
    this.chain = deps.chain;
    this.settings = deps.settings;
    this.now = deps.now ?? (() => new Date());
    this.newDocId = deps.newDocId ?? (() => generateDocId());
    this.log = deps.logger ?? consoleLogger;
  }

  private safe(error: unknown): string {
    if (error instanceof ChainError) return error.detail || error.message;
    return this.chain.describe(error);
  }

  // ---------------------------------------------------------------- monthly (SPEC 5)

  async sealMonthly(
    business: Business,
    actorId: string | null,
    period: string,
    options: SealRequestOptions = {},
  ): Promise<SealOutcome> {
    if (!PERIOD_REGEX.test(period)) {
      throw new SealError("INVALID_PERIOD", "Format periode harus YYYY-MM, misalnya 2026-11.");
    }
    return this.store.withPeriodLock(business.id, period, async () => {
      const existing = await this.store.getReport(business.id, period);
      if (existing) {
        const outcome = await this.handleExisting(existing, actorId, options);
        if (outcome) return outcome;
      }
      if ((await this.store.getPeriodStatus(business.id, period)) === "sealed") {
        throw new SealError("ALREADY_SEALED", `Periode ${periodLabel(period)} sudah disegel.`);
      }

      const window = monthlyWindow(period, this.now(), this.settings.allowCurrentPeriod);
      if (!window.ok) throw new SealError(window.code, window.message);
      const coveredUntil = window.coveredUntil;

      const noTransactions = () =>
        new SealError(
          "NO_TRANSACTIONS",
          `Belum ada transaksi terkonfirmasi pada ${periodLabel(period)}. Catat transaksi dulu sebelum menyegel.`,
        );
      // An 'out' row without a category cannot be hashed under rules 4.0 (SPEC 3.0): refuse
      // with a clear message instead of a hash error.
      const assertCategorized = (rows: readonly LedgerRow[]) => {
        const missing = uncategorizedExpenses(period, rows);
        if (missing) throw new SealError("SEAL_UNCATEGORIZED", missing.message);
      };
      // Early answer without writing anything; the data is read again once the period is locked.
      const early = await this.store.listConfirmedTransactions(business.id, period);
      if (early.length === 0) throw noTransactions();
      assertCategorized(early);

      return this.sealNew({
        business,
        actorId,
        kind: "monthly",
        period,
        coveredUntil,
        compute: async () => {
          const rows = await this.store.listConfirmedTransactions(business.id, period);
          if (rows.length === 0) throw noTransactions();
          assertCategorized(rows);
          const { dataHash, daily } = await monthlyDataHash({ businessId: business.id, period, transactions: rows, coveredUntil });
          return { dataHash, daily, rows, totals: periodTotals(rows), sample: rows.some((r) => r.source === "sample") };
        },
      });
    });
  }

  // ---------------------------------------------------------------- annual (SPEC 5.3)

  async sealAnnual(
    business: Business,
    actorId: string | null,
    year: string,
    options: SealRequestOptions = {},
  ): Promise<SealOutcome> {
    if (!YEAR_REGEX.test(year)) throw new SealError("INVALID_PERIOD", "Format tahun harus YYYY, misalnya 2026.");
    return this.store.withPeriodLock(business.id, year, async () => {
      const existing = await this.store.getReport(business.id, year);
      if (existing) {
        const outcome = await this.handleExisting(existing, actorId, options);
        if (outcome) return outcome;
      }

      const window = annualWindow(year, this.now(), this.settings.allowCurrentPeriod);
      if (!window.ok) throw new SealError(window.code, window.message);
      const coveredUntil = window.coveredUntil;

      const compute = async (): Promise<Computed> => {
        const rows = await this.store.listConfirmedTransactions(business.id, `${year}-`);
        const monthOf = (r: LedgerRow) => String(r.trx_date).slice(0, 7);
        const monthly = await this.store.listMonthlyReports(business.id, year);
        const sealed = monthly
          .filter((r): r is SentReport => r.status === "sealed" && isSent(r))
          .sort((a, b) => (a.period < b.period ? -1 : 1));

        const readiness = annualReadiness(year, rows.map(monthOf), sealed.map((r) => r.period));
        if (!readiness.ok) throw new SealError("ANNUAL_NOT_READY", readiness.message);

        // Each monthly dataHash is recomputed from the database and must match (SPEC 3.8).
        for (const m of sealed) {
          // A month sealed under rules 3.0 can hold 'out' rows without a category. Those rows
          // cannot be hashed under 4.0 and the month is locked, so it can never be included.
          if (uncategorizedExpenses(m.period, rows.filter((r) => monthOf(r) === m.period))) {
            this.log.error("annual: month sealed under old hash rules", { docId: m.docId, period: m.period });
            throw new SealError(
              "ANNUAL_DATA_MISMATCH",
              `Laporan ${periodLabel(m.period)} disegel dengan aturan lama (pengeluaran tanpa kategori), jadi tidak bisa dimasukkan ke laporan tahunan.`,
            );
          }
          const again = await monthlyDataHash({
            businessId: business.id,
            period: m.period,
            transactions: rows.filter((r) => monthOf(r) === m.period),
            coveredUntil: m.coveredUntil,
          });
          if (again.dataHash !== m.dataHash) {
            this.log.error("annual data mismatch", { docId: m.docId, period: m.period });
            throw new SealError(
              "ANNUAL_DATA_MISMATCH",
              `Data ${periodLabel(m.period)} tidak sama dengan yang disegel. Laporan tahunan tidak bisa dibuat.`,
            );
          }
        }

        const sealedPeriods = new Set(sealed.map((r) => r.period));
        const included = rows.filter((r) => sealedPeriods.has(monthOf(r)));
        const totals = periodTotals(included);
        const dataHash = await annualDataHash({
          businessId: business.id,
          year,
          months: sealed.map((r) => ({ period: r.period, data_hash: r.dataHash })),
          summary: {
            net_profit: totals.netProfit,
            total_in: totals.totalIn,
            total_out: totals.totalOut,
            total_prive: totals.totalPrive,
            transaction_count: totals.transactionCount,
          },
          coveredUntil,
        });
        return {
          dataHash,
          totals,
          sample: included.some((r) => r.source === "sample"),
          months: sealed.map((r) => ({ period: r.period, docId: r.docId, dataHash: r.dataHash })),
        };
      };

      // BR-11 and ANNUAL_DATA_MISMATCH are answered before anything is written.
      await compute();
      return this.sealNew({ business, actorId, kind: "annual", period: year, coveredUntil, compute });
    });
  }

  // ---------------------------------------------------------------- new seal

  /** Returns null when an abandoned row was cleaned up and a fresh seal may start. */
  private async handleExisting(
    existing: Report,
    actorId: string | null,
    options: SealRequestOptions,
  ): Promise<SealOutcome | null> {
    if (existing.status === "sealed") {
      throw new SealError("ALREADY_SEALED", `${periodName(existing.kind, existing.period)} sudah disegel.`);
    }
    return options.resend ? this.resend(existing, actorId) : this.reconcile(existing, actorId);
  }

  private async pickDocId(mode: Report["sealMode"], tried: Set<string>): Promise<string> {
    for (let i = 0; i < DOC_ID_ATTEMPTS; i++) {
      const docId = this.newDocId();
      try {
        assertDocId(docId);
      } catch (error) {
        if (error instanceof InvalidDocIdError) throw new SealError("INVALID_DOC_ID", "ID dokumen tidak valid.");
        throw error;
      }
      if (tried.has(docId)) continue;
      tried.add(docId);
      if (await this.store.docIdExists(docId)) continue;
      if (mode === "contract" && (await this.chain.readContractSeal(docId)).sealedAt !== 0n) continue;
      return docId;
    }
    throw new SealError("INTERNAL", "ID dokumen baru tidak bisa dibuat. Silakan coba lagi.");
  }

  /** Steps 3-4: docId and pending row. The row locks the period before any hashing. */
  private async createPendingRow(s: NewSeal): Promise<Report> {
    const tried = new Set<string>();
    for (let i = 0; i < DOC_ID_ATTEMPTS; i++) {
      let docId: string;
      try {
        docId = await this.pickDocId(this.settings.mode, tried);
      } catch (error) {
        if (error instanceof SealError) throw error;
        this.log.error("docId check failed", { error: this.safe(error) });
        throw new SealError("SEAL_FAILED", MESSAGES.sendFailed);
      }
      try {
        return await this.store.insertPendingReport({
          docId,
          businessId: s.business.id,
          kind: s.kind,
          period: s.period,
          coveredUntil: s.coveredUntil,
          sealMode: this.settings.mode,
          submittedAt: this.now(),
        });
      } catch (error) {
        if (error instanceof ReportConflictError && error.field === "doc_id") continue;
        if (error instanceof ReportConflictError) {
          throw new SealError("ALREADY_SEALED", `${periodName(s.kind, s.period)} sedang atau sudah disegel.`);
        }
        throw error;
      }
    }
    throw new SealError("INTERNAL", "ID dokumen baru tidak bisa dibuat. Silakan coba lagi.");
  }

  private async sealNew(s: NewSeal): Promise<SealOutcome> {
    const row = await this.createPendingRow(s);

    // Steps 5-7. Nothing has been sent: any failure here removes the row and the PDF.
    let prepared: PreparedReport;
    let uploadedPath: string | null = null;
    try {
      const first = await s.compute();
      if (first.daily) await this.store.saveDailyHashes(s.business.id, s.period, first.daily);
      const pdf = await buildBasicReportPdf({
        kind: s.kind,
        docId: row.docId,
        businessName: s.business.name,
        period: s.period,
        coveredUntil: s.coveredUntil,
        dataHash: first.dataHash,
        sealDate: jakartaDate(this.now()),
        verifyUrl: `${this.settings.appBaseUrl}/v/${row.docId}`,
        sample: first.sample,
        totals: first.totals,
        months: first.months,
        details: s.kind === "monthly" && first.rows ? await this.pdfDetails(s, first.rows) : undefined,
      });
      const fileHash = await computeFileHash(pdf);

      // The pending row blocks transaction writes; reading again proves nothing slipped in.
      const again = await s.compute();
      if (again.dataHash !== first.dataHash) {
        this.log.error("data changed during seal; nothing sent", { docId: row.docId });
        throw new SealError(
          "SEAL_DATA_CHANGED",
          "Data transaksi berubah saat proses segel. Periode tidak dikunci; silakan segel ulang.",
        );
      }

      const filePath = `${s.business.id}/${row.docId}.pdf`;
      try {
        await this.files.upload(filePath, pdf);
        uploadedPath = filePath;
      } catch (error) {
        this.log.error("pdf upload failed", { docId: row.docId, error: this.safe(error) });
        throw new SealError("STORAGE_FAILED", MESSAGES.storage);
      }
      await this.store.setPendingContent(row.id, first.dataHash, fileHash, filePath);
      prepared = { ...row, dataHash: first.dataHash, fileHash, filePath };
    } catch (error) {
      await this.store.deletePendingReport(row.id).catch((e: unknown) => {
        this.log.error("pending row cleanup failed", { docId: row.docId, error: this.safe(e) });
      });
      if (uploadedPath) await this.removeFile(uploadedPath);
      if (error instanceof SealError) throw error;
      this.log.error("seal preparation failed", { docId: row.docId, error: this.safe(error) });
      throw new SealError("INTERNAL", "Laporan gagal disiapkan. Periode tidak dikunci; silakan coba lagi.");
    }

    // Step 8: send.
    let sent;
    try {
      sent = await this.chain.sendSeal({
        mode: prepared.sealMode,
        docId: prepared.docId,
        dataHash: prepared.dataHash,
        fileHash: prepared.fileHash,
      });
    } catch (error) {
      await this.cleanup(prepared);
      this.log.error("seal not sent", { docId: prepared.docId, error: this.safe(error) });
      if (error instanceof ChainError && error.kind === "wrong-chain") {
        throw new SealError("CONFIG_ERROR", MESSAGES.config);
      }
      throw new SealError("SEAL_FAILED", MESSAGES.sendFailed);
    }

    const submittedAt = this.now();
    try {
      await this.store.updatePendingTx(prepared.id, sent.txHash, submittedAt);
    } catch (error) {
      // The transaction is out but its hash is not saved. The row keeps the period locked;
      // reconciliation finds the seal by docId (getSeal + Sealed log) or offers a resend.
      this.log.error("tx hash not saved after send", { docId: prepared.docId, txHash: sent.txHash, error: this.safe(error) });
      return this.pending(prepared, false);
    }
    return this.awaitOutcome({ ...prepared, txHash: sent.txHash, submittedAt }, s.actorId);
  }

  /**
   * Display data for the full monthly PDF (SPEC 5.1, 16). Read after dataHash was computed and
   * never fed back into it: the PDF only adds fileHash.
   */
  private async pdfDetails(s: NewSeal, rows: LedgerRow[]): Promise<MonthlyReportDetails> {
    const flowBefore = await this.store.cashFlowBefore(s.business.id, `${s.period}-01`);
    const openingCash = (s.business.openingCash ?? 0) + flowBefore;
    const time = (v: string | Date) => new Date(v).getTime();
    const sorted = [...rows].sort((a, b) =>
      a.trx_date === b.trx_date ? time(a.created_at) - time(b.created_at) : a.trx_date < b.trx_date ? -1 : 1,
    );
    const chainId = this.chain.config.chainId;
    const network =
      chainId === SEPOLIA_CHAIN_ID
        ? `Ethereum Sepolia (chain id ${chainId})`
        : chainId === ANVIL_CHAIN_ID
          ? `Jaringan uji lokal (chain id ${chainId})`
          : `chain id ${chainId}`;
    return {
      network,
      contractAddress: this.settings.mode === "contract" ? (this.chain.config.contractAddress ?? null) : null,
      // Profile as read at seal time (TASKS langkah B3); printed only, never hashed.
      profile: s.business.profile ?? null,
      openingCash,
      closingCash: openingCash + cashFlow(rows),
      channels: channelSummary(rows),
      transactions: sorted.map((r) => ({
        trx_date: r.trx_date,
        type: r.type,
        channel: r.channel,
        // Same hashed row: the PDF cost analysis reads its category from here (SPEC 16.6).
        category: r.category,
        item: r.item,
        quantity: r.quantity,
        amount: r.amount,
        note: r.note,
        source: r.source,
      })),
    };
  }

  // ---------------------------------------------------------------- after sending

  /** Step 9 after a send: receipt, or getSeal / receipt check on timeout. */
  private async awaitOutcome(report: SentReport, actor: string | null): Promise<SealOutcome> {
    const receipt = await this.chain.waitForReceipt(report.txHash, this.settings.receiptTimeoutMs);
    try {
      if (receipt?.status === "success") return await this.confirmOnChain(report, actor);
      if (receipt?.status === "reverted") return await this.onReverted(report, actor);
      // Timeout or RPC error: check the chain, never roll back.
      if (report.sealMode === "contract") {
        const onChain = await this.chain.readContractSeal(report.docId);
        if (sameSeal(onChain, report)) return await this.finalize(report, actor);
        if (onChain.sealedAt !== 0n) return await this.conflict(report, onChain);
      } else {
        const r = await this.chain.getReceipt(report.txHash);
        if (r?.status === "success") return await this.confirmOnChain(report, actor);
        if (r?.status === "reverted") return await this.onReverted(report, actor);
      }
    } catch (error) {
      if (error instanceof SealError) throw error;
      this.log.warn("chain check failed; report stays pending", { docId: report.docId, error: this.safe(error) });
    }
    return this.pending(report, false);
  }

  /** Receipt succeeded: confirm the chain shows exactly our hashes, then finalize. */
  private async confirmOnChain(report: SentReport, actor: string | null): Promise<SealOutcome> {
    if (report.sealMode === "contract") {
      const onChain = await this.chain.readContractSeal(report.docId);
      if (sameSeal(onChain, report)) return this.finalize(report, actor);
      if (onChain.sealedAt !== 0n) return this.conflict(report, onChain);
      return this.pending(report, false);
    }
    const read = await this.chain.readTxDataSeal(report.txHash);
    if (read.status === "ok" && read.dataHash === report.dataHash && read.fileHash === report.fileHash) {
      return this.finalize(report, actor);
    }
    this.log.error("tx-data seal does not match", { docId: report.docId, txHash: report.txHash, read: read.status });
    await this.cleanup(report);
    throw new SealError("SEAL_FAILED", MESSAGES.sendFailed);
  }

  /** Receipt reverted (SPEC 5 step 8, 5.2 step 4). */
  private async onReverted(report: SentReport, actor: string | null): Promise<SealOutcome> {
    if (report.sealMode === "contract") {
      const onChain = await this.chain.readContractSeal(report.docId);
      // AlreadySealed with the same hashes: an earlier send of this docId was mined.
      if (sameSeal(onChain, report)) return this.finalizeFromChain(report, actor);
      if (onChain.sealedAt !== 0n) return this.conflict(report, onChain);
    }
    this.log.error("seal transaction reverted", { docId: report.docId, txHash: report.txHash });
    await this.cleanup(report);
    throw new SealError("SEAL_FAILED", MESSAGES.sendFailed);
  }

  private async conflict(report: PreparedReport, onChain: OnChainSeal): Promise<never> {
    this.log.error("SEAL_CONFLICT", {
      docId: report.docId,
      sent: { dataHash: report.dataHash, fileHash: report.fileHash },
      onChain: { dataHash: onChain.dataHash, fileHash: onChain.fileHash },
    });
    await this.cleanup(report);
    throw new SealError("SEAL_CONFLICT", MESSAGES.conflict);
  }

  private async finalize(report: SentReport, actor: string | null): Promise<SealOutcome> {
    await this.store.finalizeReport(report, actor, this.now());
    const fresh = await this.store.getReport(report.businessId, report.period);
    if (!fresh || fresh.status !== "sealed") throw new SealError("INTERNAL", "Status segel tidak bisa diperbarui.");
    return { status: "sealed", report: toView(fresh) };
  }

  /**
   * The contract already holds exactly this report's hashes, but the stored tx hash may be
   * missing or belong to a later send that was never mined. The Sealed log gives the real one.
   */
  private async finalizeFromChain(report: PreparedReport, actor: string | null): Promise<SealOutcome> {
    const ageSeconds = Math.max(0, (this.now().getTime() - report.submittedAt.getTime()) / 1000);
    const lookback = BigInt(Math.ceil(ageSeconds / BLOCK_SECONDS) + 600);
    let txHash: `0x${string}` | null = null;
    try {
      txHash = await this.chain.findSealTxHash(report.docId, lookback > MAX_LOOKBACK_BLOCKS ? MAX_LOOKBACK_BLOCKS : lookback);
    } catch (error) {
      this.log.warn("Sealed log lookup failed", { docId: report.docId, error: this.safe(error) });
    }
    txHash ??= report.txHash;
    if (!txHash) {
      this.log.warn("seal on chain but tx hash unknown; report stays pending", { docId: report.docId });
      return this.pending(report, false);
    }
    if (txHash !== report.txHash) await this.store.updatePendingTx(report.id, txHash, report.submittedAt);
    return this.finalize({ ...report, txHash }, actor);
  }

  private pending(report: Report, canResend: boolean): SealOutcome {
    return {
      status: "pending",
      report: toView(report),
      canResend,
      message: canResend ? MESSAGES.resendable : MESSAGES.pending,
    };
  }

  /** Definite failure: delete the pending row and the uploaded file; the period stays open. */
  private async cleanup(report: Report): Promise<void> {
    await this.store.deletePendingReport(report.id);
    if (report.filePath) await this.removeFile(report.filePath);
  }

  private async removeFile(path: string): Promise<void> {
    try {
      await this.files.remove(path);
    } catch (error) {
      this.log.warn("pdf cleanup failed", { path, error: this.safe(error) });
    }
  }

  // ---------------------------------------------------------------- SPEC 5.2

  /**
   * Reconciles a pending report. Never sends a transaction. Read errors keep it pending.
   * Returns null when the row was abandoned before its hashes were stored (so nothing was
   * ever sent) and has been removed; the caller may then start a fresh seal.
   * Callers hold the period lock, so a row seen here is never in use by a live request.
   */
  async reconcile(report: Report, actor: string | null): Promise<SealOutcome | null> {
    if (!isPrepared(report)) {
      this.log.warn("abandoned pending row removed (nothing was sent)", { docId: report.docId });
      await this.cleanup(report);
      return null;
    }
    const ageMs = this.now().getTime() - report.submittedAt.getTime();
    const timedOut = ageMs >= this.settings.pendingTimeoutMinutes * 60_000;
    try {
      if (!isSent(report)) {
        // Hashes stored but no tx hash: the process may have stopped right after sending.
        if (report.sealMode === "contract") {
          const onChain = await this.chain.readContractSeal(report.docId);
          if (sameSeal(onChain, report)) return await this.finalizeFromChain(report, actor);
          if (onChain.sealedAt !== 0n) return await this.conflict(report, onChain);
        }
        return this.pending(report, timedOut);
      }

      const receipt = await this.chain.getReceipt(report.txHash);
      if (receipt?.status === "success") return await this.confirmOnChain(report, actor);
      if (receipt?.status === "reverted") return await this.onReverted(report, actor);

      const known = await this.chain.transactionKnown(report.txHash);
      if (known || !timedOut) return this.pending(report, false);

      if (report.sealMode === "contract") {
        const onChain = await this.chain.readContractSeal(report.docId);
        if (sameSeal(onChain, report)) return await this.finalizeFromChain(report, actor);
        if (onChain.sealedAt !== 0n) return await this.conflict(report, onChain);
      }
      return this.pending(report, true);
    } catch (error) {
      if (error instanceof SealError) throw error;
      this.log.warn("reconcile read failed; report stays pending", { docId: report.docId, error: this.safe(error) });
      return this.pending(report, false);
    }
  }

  /**
   * "Batalkan dan kirim ulang" (SPEC 5.2 step 5): same docId, hashes and PDF; new tx_hash.
   * Allowed only when reconciliation says the old transaction is gone after the timeout.
   */
  async resend(report: Report, actor: string | null): Promise<SealOutcome | null> {
    const state = await this.reconcile(report, actor);
    if (state === null || state.status !== "pending") return state;
    if (!state.canResend || !isPrepared(report)) {
      throw new SealError("RESEND_NOT_ALLOWED", "Segel masih menunggu konfirmasi jaringan, jadi belum perlu dikirim ulang.");
    }
    let sent;
    try {
      sent = await this.chain.sendSeal({
        mode: report.sealMode,
        docId: report.docId,
        dataHash: report.dataHash,
        fileHash: report.fileHash,
      });
    } catch (error) {
      if (error instanceof ChainError && error.kind === "estimate-reverted" && error.revertName === "AlreadySealed") {
        // An earlier send was mined after all: idempotent if the hashes match.
        const onChain = await this.chain.readContractSeal(report.docId);
        if (sameSeal(onChain, report)) return this.finalizeFromChain(report, actor);
        return this.conflict(report, onChain);
      }
      this.log.error("resend not sent", { docId: report.docId, error: this.safe(error) });
      throw new SealError("SEAL_FAILED", "Kirim ulang segel gagal. Laporan tetap menunggu; silakan coba lagi.");
    }
    const submittedAt = this.now();
    await this.store.updatePendingTx(report.id, sent.txHash, submittedAt);
    return this.awaitOutcome({ ...report, txHash: sent.txHash, submittedAt }, actor);
  }
}
