/**
 * Transaction form: field values as typed, validation (zod), and the draft sent to the
 * database. created_at and source are never part of the draft: the server and triggers set
 * them (CLAUDE.md rule 5, BR-12).
 */
import { z } from "zod";
import { normalizeText } from "@/lib/hash/canonicalize";
import { T } from "@/lib/text";
import { parseRupiah, todayJakarta } from "./format";

export const TYPES = ["in", "out", "prive"] as const;
export const CHANNELS = ["cash", "qris", "transfer"] as const;
/** Expense categories (SPEC 3.0 version 4.0): required for 'out', null for 'in' and 'prive'. */
export const CATEGORIES = ["hpp", "biaya_tetap", "biaya_lain"] as const;
export type TxType = (typeof TYPES)[number];
export type TxChannel = (typeof CHANNELS)[number];
export type TxCategory = (typeof CATEGORIES)[number];

/** What the form inputs hold (strings, as typed). */
export interface TransactionFormValues {
  trx_date: string;
  type: string;
  channel: string;
  /** Only used when type is 'out'; ignored (sent as null) for 'in' and 'prive'. */
  category: string;
  item: string;
  quantity: string;
  amount: string;
  note: string;
}

/** What is written to the transactions table (besides business_id and period). */
export interface TransactionDraft {
  trx_date: string;
  type: TxType;
  channel: TxChannel;
  category: TxCategory | null;
  item: string;
  /** Always set by the form; the column itself stays nullable for older rows (SPEC 3.0). */
  quantity: number;
  amount: number;
  note: string | null;
}

export type FieldErrors = Partial<Record<keyof TransactionFormValues, string>>;

export function emptyForm(date: string): TransactionFormValues {
  return { trx_date: date, type: "in", channel: "cash", category: "", item: "", quantity: "", amount: "", note: "" };
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * Validates the form. `today` (YYYY-MM-DD, Asia/Jakarta) blocks future dates (BR-05).
 * Text is normalized the same way the hash module does (SPEC 3.0).
 */
export function validateTransaction(
  values: TransactionFormValues,
  today: string = todayJakarta(),
): { ok: true; draft: TransactionDraft } | { ok: false; errors: FieldErrors } {
  const schema = z.object({
    trx_date: z
      .string()
      .refine(isRealDate, T.validation.dateRequired)
      .refine((d) => d <= today, T.validation.dateFuture),
    type: z.enum(TYPES, { message: T.validation.typeInvalid }),
    channel: z.enum(CHANNELS, { message: T.validation.channelInvalid }),
    category: z.string(),
    item: z
      .string()
      .transform((s) => normalizeText(s))
      .refine((s) => s.length > 0, T.validation.itemRequired)
      .refine((s) => s.length <= 200, T.validation.itemTooLong),
    quantity: z
      .string()
      .transform((s) => s.trim())
      .refine((s) => s !== "", T.validation.quantityRequired)
      .refine((s) => /^[1-9]\d{0,8}$/.test(s), T.validation.quantityInvalid)
      .transform(Number),
    amount: z
      .string()
      .refine((s) => parseRupiah(s) !== null, T.validation.amountInvalid)
      .transform((s) => parseRupiah(s) as number),
    note: z
      .string()
      .transform((s) => normalizeText(s))
      .refine((s) => s.length <= 500, T.validation.noteTooLong)
      .transform((s) => (s === "" ? null : s)),
  });

  let parsed;
  try {
    parsed = schema.safeParse(values);
  } catch {
    // normalizeText rejects malformed Unicode.
    return { ok: false, errors: { item: T.validation.itemRequired } };
  }
  const errors: FieldErrors = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof TransactionFormValues | undefined;
      if (key && !errors[key]) errors[key] = issue.message;
    }
  }
  // Category rule (SPEC 3.0 version 4.0): 'out' must pick one; 'in' and 'prive' always send null.
  let category: TxCategory | null = null;
  if (values.type === "out") {
    if ((CATEGORIES as readonly string[]).includes(values.category)) category = values.category as TxCategory;
    else errors.category = T.validation.categoryRequired;
  }
  if (!parsed.success || errors.category) return { ok: false, errors };
  return { ok: true, draft: { ...parsed.data, category } };
}

/** Form values for editing an existing row. */
export function formFromRow(row: {
  trx_date: string;
  type: string;
  channel: string;
  category?: string | null;
  item: string;
  quantity: number | null;
  amount: number;
  note: string | null;
}): TransactionFormValues {
  return {
    trx_date: row.trx_date,
    type: row.type,
    channel: row.channel,
    // An 'out' row from before migration 0009 has no category: the form asks for one.
    category: row.category ?? "",
    item: row.item,
    // Older rows may have no quantity: the form stays empty and asks for one.
    quantity: row.quantity === null ? "" : String(row.quantity),
    amount: String(row.amount),
    note: row.note ?? "",
  };
}
