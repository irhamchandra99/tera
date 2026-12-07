-- Row Level Security (SPEC 4.2, BR-01, CLAUDE.md rule 7).
-- Every business sees and changes only its own rows. The anon role gets nothing:
-- the public verification page reads through a server route with the service role.
-- reports, daily_hashes, and audit_logs are written only by the server (service role)
-- or by SECURITY DEFINER triggers, so clients only get SELECT on them.

-- True when the current user owns the business. SECURITY DEFINER so policies on child
-- tables do not depend on the caller's policies on businesses.
create function public.tera_owns_business(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.businesses
    where id = p_business_id and owner_id = (select auth.uid())
  );
$$;

alter table public.businesses enable row level security;
alter table public.periods enable row level security;
alter table public.transactions enable row level security;
alter table public.reports enable row level security;
alter table public.daily_hashes enable row level security;
alter table public.share_tokens enable row level security;
alter table public.audit_logs enable row level security;

-- Table privileges: least privilege per role, on top of the policies below.
revoke all on public.businesses, public.periods, public.transactions, public.reports,
  public.daily_hashes, public.share_tokens, public.audit_logs from anon, authenticated;

grant select, insert, update on public.businesses to authenticated;
grant select, insert on public.periods to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select on public.reports to authenticated;
grant select on public.daily_hashes to authenticated;
grant select, insert, update on public.share_tokens to authenticated;
grant select on public.audit_logs to authenticated;

grant all on public.businesses, public.periods, public.transactions, public.reports,
  public.daily_hashes, public.share_tokens to service_role;
grant select, insert on public.audit_logs to service_role;
grant usage on sequence public.audit_logs_id_seq to service_role;
revoke update, delete, truncate on public.audit_logs from service_role;

revoke execute on function public.tera_owns_business(uuid) from public, anon;
revoke execute on function public.tera_assert_period_writable(uuid, text) from public, anon;
grant execute on function public.tera_owns_business(uuid) to authenticated, service_role;
grant execute on function public.tera_assert_period_writable(uuid, text) to authenticated, service_role;

-- businesses: owner only. No client delete (deleting a business removes its audit trail).
create policy businesses_select on public.businesses
  for select to authenticated using (owner_id = (select auth.uid()));
create policy businesses_insert on public.businesses
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy businesses_update on public.businesses
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- periods: clients may read and open a period; only the server seals it.
create policy periods_select on public.periods
  for select to authenticated using (public.tera_owns_business(business_id));
create policy periods_insert on public.periods
  for insert to authenticated
  with check (public.tera_owns_business(business_id) and status = 'open' and sealed_at is null);

-- transactions: full CRUD on own rows; the period lock lives in the trigger (0002).
create policy transactions_select on public.transactions
  for select to authenticated using (public.tera_owns_business(business_id));
create policy transactions_insert on public.transactions
  for insert to authenticated with check (public.tera_owns_business(business_id));
create policy transactions_update on public.transactions
  for update to authenticated
  using (public.tera_owns_business(business_id))
  with check (public.tera_owns_business(business_id));
create policy transactions_delete on public.transactions
  for delete to authenticated using (public.tera_owns_business(business_id));

-- reports and daily_hashes: read-only for the owner.
create policy reports_select on public.reports
  for select to authenticated using (public.tera_owns_business(business_id));
create policy daily_hashes_select on public.daily_hashes
  for select to authenticated using (public.tera_owns_business(business_id));

-- share_tokens: owner of the report's business.
create policy share_tokens_select on public.share_tokens
  for select to authenticated using (
    exists (select 1 from public.reports r where r.id = report_id and public.tera_owns_business(r.business_id))
  );
create policy share_tokens_insert on public.share_tokens
  for insert to authenticated with check (
    exists (select 1 from public.reports r where r.id = report_id and public.tera_owns_business(r.business_id))
  );
create policy share_tokens_update on public.share_tokens
  for update to authenticated
  using (
    exists (select 1 from public.reports r where r.id = report_id and public.tera_owns_business(r.business_id))
  )
  with check (
    exists (select 1 from public.reports r where r.id = report_id and public.tera_owns_business(r.business_id))
  );

-- audit_logs: read-only for the owner. Rows are written by triggers or the server.
create policy audit_logs_select on public.audit_logs
  for select to authenticated using (public.tera_owns_business(business_id));
