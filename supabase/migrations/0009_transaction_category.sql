-- Expense category (SPEC 3.0 and 4, hash rules version 4.0, 8 Dec 2026).
-- Every 'out' transaction carries one category that is hashed, so HPP and BEP figures in a
-- sealed report are covered by the seal. 'in' and 'prive' carry null.
--
-- 1. transactions.category: null, 'hpp', 'biaya_tetap', or 'biaya_lain'. Literal values only
--    (no \w or [[:...:]] classes, SPEC 4.1). Every existing row is null, so this check is
--    validated at once.
-- 2. "type = 'out' needs a category, every other type has null" is added NOT VALID: Postgres
--    checks it for every row inserted or updated from now on, but leaves existing rows alone.
--    Older 'out' rows without a category stay readable; the seal flow refuses a period that
--    still holds one (SEAL_UNCATEGORIZED) instead of hashing it, and editing such a row
--    requires choosing a category first.
--
-- Triggers are untouched: tera_transactions_guard (period lock, created_at, sample guard)
-- runs BEFORE the row is written, and check constraints are evaluated after it, so a sealed or
-- pending period is still refused with TERA_PERIOD_SEALED / TERA_PERIOD_PENDING first. The
-- audit trigger tera_audit_transactions stores to_jsonb(old) and to_jsonb(new), so the new
-- column is recorded in audit_logs.before / after without any change.

alter table public.transactions
  add column category text;

alter table public.transactions
  add constraint transactions_category_check
  check (category is null or category in ('hpp', 'biaya_tetap', 'biaya_lain'));

alter table public.transactions
  add constraint transactions_category_type_check
  check ((type = 'out' and category is not null) or (type <> 'out' and category is null))
  not valid;

comment on column public.transactions.category is
  'Kategori pengeluaran (SPEC 3.0 versi 4.0): hpp | biaya_tetap | biaya_lain untuk type out, null untuk in dan prive. Ikut di-hash.';
