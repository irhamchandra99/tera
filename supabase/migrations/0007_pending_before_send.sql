-- Pending report row before the seal transaction is sent (SPEC 5, approved 7 Dec 2026).
--
-- The seal flow now inserts the `pending` reports row first, under the period lock. The row
-- locks the period at once (trigger tera_transactions_guard), so the data is hashed while no
-- transaction can change, and a failure before sending leaves nothing on chain.
--
-- 1. While a report is pending, data_hash, file_hash, file_path, and tx_hash may be empty:
--    they are filled in as the flow proceeds. A sealed report has all four (invariant SPEC 5).
--    A tx_hash implies the hashes and file it was sent with.
-- 2. Writers and the pending insert are serialized per (business_id, period) with
--    transaction-level advisory locks: every transaction write takes the lock in shared mode
--    (in tera_assert_period_writable), and inserting a monthly pending report takes it in
--    exclusive mode. The insert therefore waits for writes already in flight to commit, and
--    every later write sees the pending row. tera_assert_period_writable becomes VOLATILE so
--    its queries take a fresh snapshot after the lock is granted.

alter table public.reports alter column data_hash drop not null;
alter table public.reports alter column file_hash drop not null;
alter table public.reports alter column file_path drop not null;
alter table public.reports alter column tx_hash drop not null;

alter table public.reports add constraint reports_sealed_complete_check check (
  status = 'pending'
  or (tx_hash is not null and data_hash is not null and file_hash is not null and file_path is not null)
);

alter table public.reports add constraint reports_tx_needs_hashes_check check (
  tx_hash is null
  or (data_hash is not null and file_hash is not null and file_path is not null)
);

-- Hashes and file are written together, once.
alter table public.reports add constraint reports_hashes_together_check check (
  (data_hash is null) = (file_hash is null) and (data_hash is null) = (file_path is null)
);

-- Lock key shared by writers (shared mode) and the pending insert (exclusive mode).
create function public.tera_period_lock_key(p_business_id uuid, p_period text)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select hashtextextended('tera:period-write:' || p_business_id::text || '|' || p_period, 0);
$$;

-- Supabase default privileges grant EXECUTE on new functions to anon, authenticated and
-- service_role (see 0005). Only the owner needs these: they run inside SECURITY DEFINER code
-- and triggers, where EXECUTE is not checked for the trigger function.
revoke all on function public.tera_period_lock_key(uuid, text) from public, anon, authenticated, service_role;

create or replace function public.tera_assert_period_writable(p_business_id uuid, p_period text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.tera_owns_business(p_business_id) then
    return;
  end if;
  -- Waits while a pending report is being inserted for this period; released at commit.
  perform pg_advisory_xact_lock_shared(public.tera_period_lock_key(p_business_id, p_period));
  if exists (
    select 1 from public.periods
    where business_id = p_business_id and period = p_period and status = 'sealed'
  ) then
    raise exception 'TERA_PERIOD_SEALED: periode % sudah disegel dan terkunci', p_period
      using hint = 'Buat transaksi koreksi pada periode yang masih terbuka.';
  end if;
  if exists (
    select 1 from public.reports
    where business_id = p_business_id and kind = 'monthly' and period = p_period and status = 'pending'
  ) then
    raise exception 'TERA_PERIOD_PENDING: periode % sedang menunggu konfirmasi segel', p_period;
  end if;
end;
$$;

-- Inserting a monthly pending report waits for in-flight transaction writes of that period.
create function public.tera_reports_pending_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind = 'monthly' and new.status = 'pending' then
    perform pg_advisory_xact_lock(public.tera_period_lock_key(new.business_id, new.period));
  end if;
  return new;
end;
$$;

revoke all on function public.tera_reports_pending_lock() from public, anon, authenticated, service_role;

create trigger reports_pending_lock
before insert on public.reports
for each row execute function public.tera_reports_pending_lock();
