/**
 * Data access for the frontend. Every function takes a Supabase client signed in as the user,
 * so Row Level Security limits each query to the user's own business. The business id is
 * always read from the database for the signed-in user, never taken from user input.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { mapDbError, mapLoginError } from "./errors";
import { periodOf } from "./format";
import type { TransactionDraft } from "./transaction-form";

export type Client = SupabaseClient<Database>;
export type Result<T> = { ok: true; data: T } | { ok: false; message: string };

export interface BusinessInfo {
  id: string;
  name: string;
  openingCash: number;
}

export interface TransactionItem {
  id: string;
  trx_date: string;
  type: string;
  channel: string;
  item: string;
  quantity: number | null;
  amount: number;
  note: string | null;
  source: string;
  status: string;
  created_at: string;
}

/** open: editable; sealed: locked for good; pending: locked while a seal is confirming. */
export type MonthLock = "open" | "sealed" | "pending";

export interface ReportItem {
  id: string;
  docId: string;
  kind: string;
  period: string;
  status: string;
  txHash: string | null;
  sealedAt: string | null;
  submittedAt: string;
  coveredUntil: string | null;
}

export interface CashRowItem {
  trx_date: string;
  type: string;
  amount: number;
  status: string;
}

const PAGE = 1000;

function toAmount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(n) ? n : 0;
}

// ---------------------------------------------------------------- auth

export async function signIn(client: Client, email: string, password: string): Promise<Result<null>> {
  try {
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return { ok: false, message: mapLoginError(error) };
    return { ok: true, data: null };
  } catch (error) {
    return { ok: false, message: mapLoginError(error) };
  }
}

export async function signOut(client: Client): Promise<void> {
  await client.auth.signOut().catch(() => {});
}

// ---------------------------------------------------------------- business

/** The signed-in user's own business (first one), or null when there is none. */
export async function loadBusiness(client: Client, userId: string): Promise<Result<BusinessInfo | null>> {
  const { data, error } = await client
    .from("businesses")
    .select("id, name, opening_cash")
    .eq("owner_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) return { ok: false, message: mapDbError(error) };
  if (!data) return { ok: true, data: null };
  return { ok: true, data: { id: data.id, name: data.name, openingCash: toAmount(data.opening_cash) } };
}

// ---------------------------------------------------------------- transactions

export async function listMonthTransactions(client: Client, businessId: string, period: string): Promise<Result<TransactionItem[]>> {
  const { data, error } = await client
    .from("transactions")
    .select("id, trx_date, type, channel, item, quantity, amount, note, source, status, created_at")
    .eq("business_id", businessId)
    .eq("period", period)
    .order("trx_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(0, 4999);
  if (error) return { ok: false, message: mapDbError(error) };
  return { ok: true, data: (data ?? []).map((r) => ({ ...r, amount: toAmount(r.amount) })) };
}

/** Lock state of a month: sealed period, or a pending monthly report (SPEC 4.1). */
export async function loadMonthLock(client: Client, businessId: string, period: string): Promise<Result<MonthLock>> {
  const [periodRes, reportRes] = await Promise.all([
    client.from("periods").select("status").eq("business_id", businessId).eq("period", period).maybeSingle(),
    client
      .from("reports")
      .select("status")
      .eq("business_id", businessId)
      .eq("kind", "monthly")
      .eq("period", period)
      .maybeSingle(),
  ]);
  if (periodRes.error) return { ok: false, message: mapDbError(periodRes.error) };
  if (reportRes.error) return { ok: false, message: mapDbError(reportRes.error) };
  if (periodRes.data?.status === "sealed" || reportRes.data?.status === "sealed") return { ok: true, data: "sealed" };
  if (reportRes.data?.status === "pending") return { ok: true, data: "pending" };
  return { ok: true, data: "open" };
}

/** Every confirmed transaction dated on or before `until`, for the cash balance (SPEC 16.2). Paged. */
export async function listCashRows(client: Client, businessId: string, until: string): Promise<Result<CashRowItem[]>> {
  const out: CashRowItem[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client
      .from("transactions")
      .select("trx_date, type, amount, status")
      .eq("business_id", businessId)
      .eq("status", "confirmed")
      .lte("trx_date", until)
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) return { ok: false, message: mapDbError(error) };
    const rows = data ?? [];
    out.push(...rows.map((r) => ({ ...r, amount: toAmount(r.amount) })));
    if (rows.length < PAGE) break;
  }
  return { ok: true, data: out };
}

function draftColumns(draft: TransactionDraft) {
  return {
    trx_date: draft.trx_date,
    period: periodOf(draft.trx_date),
    type: draft.type,
    channel: draft.channel,
    item: draft.item,
    quantity: draft.quantity,
    amount: draft.amount,
    note: draft.note,
  };
}

/** Inserts a transaction. created_at and source are left to the database (default + trigger). */
export async function createTransaction(client: Client, businessId: string, draft: TransactionDraft): Promise<Result<string>> {
  const { data, error } = await client
    .from("transactions")
    .insert({ business_id: businessId, ...draftColumns(draft) })
    .select("id")
    .single();
  if (error) return { ok: false, message: mapDbError(error) };
  return { ok: true, data: data.id };
}

export async function updateTransaction(client: Client, id: string, draft: TransactionDraft): Promise<Result<null>> {
  const { data, error } = await client.from("transactions").update(draftColumns(draft)).eq("id", id).select("id");
  if (error) return { ok: false, message: mapDbError(error) };
  if (!data || data.length === 0) return { ok: false, message: mapDbError({ code: "42501" }) };
  return { ok: true, data: null };
}

export async function deleteTransaction(client: Client, id: string): Promise<Result<null>> {
  const { data, error } = await client.from("transactions").delete().eq("id", id).select("id");
  if (error) return { ok: false, message: mapDbError(error) };
  if (!data || data.length === 0) return { ok: false, message: mapDbError({ code: "42501" }) };
  return { ok: true, data: null };
}

// ---------------------------------------------------------------- reports

export async function listReports(client: Client, businessId: string): Promise<Result<ReportItem[]>> {
  const { data, error } = await client
    .from("reports")
    .select("id, doc_id, kind, period, status, tx_hash, sealed_at, submitted_at, covered_until")
    .eq("business_id", businessId)
    .order("period", { ascending: false });
  if (error) return { ok: false, message: mapDbError(error) };
  return {
    ok: true,
    data: (data ?? []).map((r) => ({
      id: r.id,
      docId: r.doc_id,
      kind: r.kind,
      period: r.period,
      status: r.status,
      txHash: r.tx_hash,
      sealedAt: r.sealed_at,
      submittedAt: r.submitted_at,
      coveredUntil: r.covered_until,
    })),
  };
}
