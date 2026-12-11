/**
 * Database types for supabase-js, written by hand from supabase/migrations (0001-0010).
 * Same shape as `supabase gen types typescript`. Rows are type aliases, not interfaces,
 * because supabase-js needs index-compatible row types. Update this file with every
 * migration that changes a table.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type TransactionType = "in" | "out" | "prive";
export type Channel = "cash" | "qris" | "transfer";
export type TransactionSource = "manual" | "voice" | "sample";
/** Required for type 'out', null for 'in' and 'prive' (migration 0009, SPEC 3.0 version 4.0). */
export type TransactionCategory = "hpp" | "biaya_tetap" | "biaya_lain";
export type TransactionStatus = "draft" | "confirmed";
export type PeriodStatus = "open" | "sealed";
export type ReportKind = "monthly" | "annual";
export type ReportStatus = "pending" | "sealed";
export type SealMode = "contract" | "tx-data";
export type AuditAction =
  | "trx_create"
  | "trx_update"
  | "trx_delete"
  | "trx_confirm"
  | "period_seal"
  | "year_seal"
  | "token_create"
  | "token_revoke";

/** Business type of the profile (migration 0010). */
export type BusinessType = "kuliner" | "kriya" | "fesyen" | "jasa" | "perdagangan" | "lainnya";

export type BusinessRow = {
  id: string;
  owner_id: string;
  name: string;
  type: string | null;
  opening_cash: number;
  created_at: string;
  // Profile (migration 0010). Not hashed. NIB and coordinates never reach the public page or the PDF.
  business_type: BusinessType | null;
  description: string | null;
  founded_year: number | null;
  address: string | null;
  city: string | null;
  province: string | null;
  /** numeric(9,6); both coordinates or neither. */
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  public_email: string | null;
  instagram: string | null;
  website: string | null;
  employee_count: number | null;
  nib: string | null;
  public_profile: boolean;
};

/** Profile columns that are optional on insert (all nullable, public_profile has a default). */
type BusinessProfileColumns =
  | "business_type"
  | "description"
  | "founded_year"
  | "address"
  | "city"
  | "province"
  | "latitude"
  | "longitude"
  | "phone"
  | "public_email"
  | "instagram"
  | "website"
  | "employee_count"
  | "nib"
  | "public_profile";

export type PeriodRow = {
  id: string;
  business_id: string;
  period: string;
  status: PeriodStatus;
  sealed_at: string | null;
};

export type TransactionRow = {
  id: string;
  business_id: string;
  period: string;
  trx_date: string;
  type: TransactionType;
  channel: Channel;
  category: TransactionCategory | null;
  item: string;
  quantity: number | null;
  amount: number;
  source: TransactionSource;
  status: TransactionStatus;
  corrects_id: string | null;
  note: string | null;
  created_at: string;
};

export type ReportRow = {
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
  submitted_at: string;
  seal_mode: SealMode;
  status: ReportStatus;
  sealed_at: string | null;
};

export type DailyHashRow = {
  business_id: string;
  period: string;
  trx_date: string;
  hash: string;
  prev_hash: string;
};

export type ShareTokenRow = {
  id: string;
  report_id: string;
  token_hash: string;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
};

export type AuditLogRow = {
  id: number;
  business_id: string;
  actor_id: string | null;
  action: AuditAction;
  entity: string;
  entity_id: string | null;
  before: Json | null;
  after: Json | null;
  created_at: string;
};

type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

export type Database = {
  public: {
    Tables: {
      businesses: Table<BusinessRow, Optional<BusinessRow, "id" | "type" | "opening_cash" | "created_at" | BusinessProfileColumns>>;
      periods: Table<PeriodRow, Optional<PeriodRow, "id" | "status" | "sealed_at">>;
      transactions: Table<
        TransactionRow,
        Optional<
          TransactionRow,
          "id" | "channel" | "category" | "quantity" | "source" | "status" | "corrects_id" | "note" | "created_at"
        >
      >;
      reports: Table<
        ReportRow,
        Optional<
          ReportRow,
          "id" | "kind" | "covered_until" | "data_hash" | "file_hash" | "file_path" | "tx_hash" | "submitted_at" | "seal_mode" | "status" | "sealed_at"
        >
      >;
      daily_hashes: Table<DailyHashRow, DailyHashRow>;
      share_tokens: Table<ShareTokenRow, Optional<ShareTokenRow, "id" | "revoked_at" | "created_at">>;
      audit_logs: Table<AuditLogRow, Optional<AuditLogRow, "id" | "actor_id" | "entity_id" | "before" | "after" | "created_at">>;
    };
    Views: Record<string, never>;
    Functions: {
      tera_owns_business: { Args: { p_business_id: string }; Returns: boolean };
      tera_assert_period_writable: { Args: { p_business_id: string; p_period: string }; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
