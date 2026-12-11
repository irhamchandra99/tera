/**
 * Postgres SealStore (production). Connects as the database owner through DATABASE_URL,
 * so it is server only. Ownership is checked by the caller (route) before any call.
 */
import type pg from "pg";
import type { SealMode } from "@/lib/chain/config";
import type { DailyHash, LedgerRow } from "@/lib/hash";
import { getPool, withAdvisoryLock } from "@/lib/supabase/pg";
import { assertDocId } from "./doc-id";
import {
  ReportConflictError,
  auditPayload,
  type Business,
  type NewPendingReport,
  type Report,
  type ReportKind,
  type SealStore,
  type SentReport,
} from "./types";

const REPORT_COLUMNS = `id, doc_id, business_id, kind, period, covered_until::text as covered_until, data_hash,
  file_hash, file_path, tx_hash, submitted_at, seal_mode, status, sealed_at`;

interface ReportDbRow {
  id: string;
  doc_id: string;
  business_id: string;
  kind: ReportKind;
  period: string;
  covered_until: string | null;
  data_hash: string | null;
  file_hash: string | null;
  file_path: string | null;
  tx_hash: string | null;
  submitted_at: Date;
  seal_mode: SealMode;
  status: "pending" | "sealed";
  sealed_at: Date | null;
}

function toReport(r: ReportDbRow): Report {
  return {
    id: r.id,
    docId: r.doc_id,
    businessId: r.business_id,
    kind: r.kind,
    period: r.period,
    coveredUntil: r.covered_until,
    dataHash: r.data_hash,
    fileHash: r.file_hash,
    filePath: r.file_path,
    txHash: r.tx_hash as `0x${string}` | null,
    submittedAt: r.submitted_at,
    sealMode: r.seal_mode,
    status: r.status,
    sealedAt: r.sealed_at,
  };
}

function toAmount(value: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new Error("amount di database bukan bilangan bulat aman.");
  return n;
}

export class PgSealStore implements SealStore {
  constructor(private readonly pool: pg.Pool = getPool()) {}

  async findBusinessByOwner(ownerId: string): Promise<Business | null> {
    // Profile columns for the PDF only (migration 0010); nib, latitude, and longitude are not read.
    const { rows } = await this.pool.query<{
      id: string;
      owner_id: string;
      name: string;
      opening_cash: string;
      business_type: string | null;
      address: string | null;
      city: string | null;
      province: string | null;
      phone: string | null;
      public_email: string | null;
      instagram: string | null;
      website: string | null;
    }>(
      `select id, owner_id, name, opening_cash::text as opening_cash,
              business_type, address, city, province, phone, public_email, instagram, website
         from public.businesses where owner_id = $1 order by created_at, id limit 1`,
      [ownerId],
    );
    const b = rows[0];
    if (!b) return null;
    const profile = {
      businessType: b.business_type,
      address: b.address,
      city: b.city,
      province: b.province,
      phone: b.phone,
      publicEmail: b.public_email,
      instagram: b.instagram,
      website: b.website,
    };
    const business: Business = { id: b.id, ownerId: b.owner_id, name: b.name, openingCash: toAmount(b.opening_cash) };
    // An empty profile is left out: the PDF then has no profile block, same as before migration 0010.
    if (Object.values(profile).some((v) => v !== null)) business.profile = profile;
    return business;
  }

  withPeriodLock<T>(businessId: string, period: string, fn: () => Promise<T>): Promise<T> {
    return withAdvisoryLock(`tera:seal:${businessId}|${period}`, fn);
  }

  async getReport(businessId: string, period: string): Promise<Report | null> {
    const { rows } = await this.pool.query<ReportDbRow>(
      `select ${REPORT_COLUMNS} from public.reports where business_id = $1 and period = $2`,
      [businessId, period],
    );
    return rows[0] ? toReport(rows[0]) : null;
  }

  async listMonthlyReports(businessId: string, year: string): Promise<Report[]> {
    const { rows } = await this.pool.query<ReportDbRow>(
      `select ${REPORT_COLUMNS} from public.reports
        where business_id = $1 and kind = 'monthly' and left(period, 5) = $2 || '-'
        order by period`,
      [businessId, year],
    );
    return rows.map(toReport);
  }

  async docIdExists(docId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query("select 1 from public.reports where doc_id = $1", [docId]);
    return (rowCount ?? 0) > 0;
  }

  async getPeriodStatus(businessId: string, period: string): Promise<"open" | "sealed" | null> {
    const { rows } = await this.pool.query<{ status: "open" | "sealed" }>(
      "select status from public.periods where business_id = $1 and period = $2",
      [businessId, period],
    );
    return rows[0]?.status ?? null;
  }

  async listConfirmedTransactions(businessId: string, prefix: string): Promise<LedgerRow[]> {
    const monthly = /^[0-9]{4}-[0-9]{2}$/.test(prefix);
    if (!monthly && !/^[0-9]{4}-$/.test(prefix)) throw new Error("Prefix periode tidak valid.");
    const { rows } = await this.pool.query<{
      id: string;
      period: string;
      trx_date: string;
      type: string;
      channel: string;
      category: string | null;
      item: string;
      quantity: number | null;
      amount: string;
      corrects_id: string | null;
      note: string | null;
      source: string;
      status: string;
      created_at: Date;
    }>(
      `select id::text, period, trx_date::text as trx_date, type, channel, category, item, quantity, amount::text as amount,
              corrects_id::text as corrects_id, note, source, status, created_at
         from public.transactions
        where business_id = $1 and status = 'confirmed'
          and ${monthly ? "period = $2" : "left(period, 5) = $2"}`,
      [businessId, prefix],
    );
    return rows.map((r) => ({ ...r, amount: toAmount(r.amount) }));
  }

  async cashFlowBefore(businessId: string, date: string): Promise<number> {
    const { rows } = await this.pool.query<{ flow: string }>(
      `select coalesce(sum(case when type = 'in' then amount else -amount end), 0)::text as flow
         from public.transactions
        where business_id = $1 and status = 'confirmed' and trx_date < $2::date`,
      [businessId, date],
    );
    const n = Number(rows[0]?.flow ?? "0");
    if (!Number.isSafeInteger(n)) throw new Error("Arus kas di luar batas bilangan bulat aman.");
    return n;
  }

  async saveDailyHashes(businessId: string, period: string, daily: readonly DailyHash[]): Promise<void> {
    if (daily.length === 0) return;
    await this.pool.query(
      `insert into public.daily_hashes (business_id, period, trx_date, hash, prev_hash)
       select $1, $2, d::date, h, p from unnest($3::text[], $4::text[], $5::text[]) as t(d, h, p)
       on conflict (business_id, trx_date) do update
         set period = excluded.period, hash = excluded.hash, prev_hash = excluded.prev_hash`,
      [businessId, period, daily.map((d) => d.date), daily.map((d) => d.hash), daily.map((d) => d.prev)],
    );
  }

  async insertPendingReport(input: NewPendingReport): Promise<Report> {
    assertDocId(input.docId);
    try {
      // For a monthly report the insert trigger (0007) waits for transaction writes already
      // in flight on this period; once committed, the row blocks every later write.
      const { rows } = await this.pool.query<ReportDbRow>(
        `insert into public.reports (doc_id, business_id, kind, period, covered_until, submitted_at, seal_mode, status)
         values ($1, $2, $3, $4, $5::date, $6, $7, 'pending')
         returning ${REPORT_COLUMNS}`,
        [input.docId, input.businessId, input.kind, input.period, input.coveredUntil, input.submittedAt, input.sealMode],
      );
      return toReport(rows[0] as ReportDbRow);
    } catch (error) {
      const e = error as { code?: string; constraint?: string };
      if (e.code === "23505") throw new ReportConflictError(e.constraint?.includes("doc_id") ? "doc_id" : "period");
      throw error;
    }
  }

  async setPendingContent(reportId: string, dataHash: string, fileHash: string, filePath: string): Promise<void> {
    const { rowCount } = await this.pool.query(
      `update public.reports set data_hash = $2, file_hash = $3, file_path = $4
        where id = $1 and status = 'pending' and data_hash is null`,
      [reportId, dataHash, fileHash, filePath],
    );
    if (rowCount !== 1) throw new Error("Laporan pending tidak ditemukan atau isinya sudah terisi.");
  }

  async updatePendingTx(reportId: string, txHash: `0x${string}`, submittedAt: Date): Promise<void> {
    const { rowCount } = await this.pool.query(
      "update public.reports set tx_hash = $2, submitted_at = $3 where id = $1 and status = 'pending'",
      [reportId, txHash, submittedAt],
    );
    if (rowCount !== 1) throw new Error("Laporan pending tidak ditemukan.");
  }

  async finalizeReport(report: SentReport, actorId: string | null, sealedAt: Date): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query("begin");
      const updated = await client.query<ReportDbRow>(
        `update public.reports set status = 'sealed', sealed_at = $2
          where id = $1 and status = 'pending'
          returning ${REPORT_COLUMNS}`,
        [report.id, sealedAt],
      );
      const row = updated.rows[0];
      if (!row) {
        await client.query("rollback");
        return false;
      }
      const sealed = toReport(row);
      if (sealed.kind === "monthly") {
        await client.query(
          `insert into public.periods (business_id, period, status, sealed_at)
           values ($1, $2, 'sealed', $3)
           on conflict (business_id, period) do update
             set status = 'sealed', sealed_at = excluded.sealed_at
             where public.periods.status = 'open'`,
          [sealed.businessId, sealed.period, sealedAt],
        );
      }
      await client.query(
        `insert into public.audit_logs (business_id, actor_id, action, entity, entity_id, before, after)
         values ($1, $2, $3, 'reports', $4, $5::jsonb, $6::jsonb)`,
        [
          sealed.businessId,
          actorId,
          sealed.kind === "monthly" ? "period_seal" : "year_seal",
          sealed.id,
          JSON.stringify({ status: "pending" }),
          JSON.stringify({ ...auditPayload(sealed), status: "sealed" }),
        ],
      );
      await client.query("commit");
      return true;
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async deletePendingReport(reportId: string): Promise<void> {
    await this.pool.query("delete from public.reports where id = $1 and status = 'pending'", [reportId]);
  }
}
