-- 1. Period format checks accept ASCII digits only.
--
-- The database uses the ICU locale provider, where the regex class \d also matches other
-- Unicode digits (for example fullwidth "２０２６-01" or Arabic-Indic "٢٠٢٦-01"). Those values
-- would pass the old checks in 0001 and break canonical data (SPEC 3.0). Every check that used
-- \d now uses [0-9]. No other check in 0001-0005 uses \d, \w, \s, or a [[:class:]].
-- Existing rows are revalidated when each constraint is added back.

alter table public.periods drop constraint periods_period_check;
alter table public.periods add constraint periods_period_check
  check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

alter table public.transactions drop constraint transactions_period_check;
alter table public.transactions add constraint transactions_period_check
  check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

alter table public.daily_hashes drop constraint daily_hashes_period_check;
alter table public.daily_hashes add constraint daily_hashes_period_check
  check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

-- reports_check was the unnamed kind/period check; it gets a descriptive name.
alter table public.reports drop constraint reports_check;
alter table public.reports add constraint reports_kind_period_check
  check (
    (kind = 'monthly' and period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
    or (kind = 'annual' and period ~ '^[0-9]{4}$')
  );

-- 2. tera_assert_period_writable no longer answers for other businesses.
--
-- Authenticated users need EXECUTE on it (the SECURITY INVOKER trigger tera_transactions_guard
-- calls it as the client), so it is also reachable as an RPC. Before this change a user could
-- pass any business_id and learn from the error whether that business's period was sealed or
-- pending. Now a signed-in user (auth.uid() set) who does not own the business gets no answer.
-- Their write is still rejected by RLS: WITH CHECK on insert, and USING hides other businesses'
-- rows from update and delete, so the trigger never runs for them.
-- Server code (service role JWT, no auth.uid()) and the database owner keep the full check.

create or replace function public.tera_assert_period_writable(p_business_id uuid, p_period text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.tera_owns_business(p_business_id) then
    return;
  end if;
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
