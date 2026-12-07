-- Tera integrity triggers (SPEC 4.1, BR-04, BR-12, CLAUDE.md rules 4, 5, 9).
--
-- Error messages start with a stable code (TERA_...) so the API can map them to
-- friendly Indonesian messages.
--
-- Deleting a whole business (only the service role can, see 0003) cascades to every
-- child table. The guards below allow a delete only when the parent business no
-- longer exists, so that cascade still works while direct deletes stay blocked.

-- True for roles that run server-side code: the Supabase service role and the
-- database owner used by migrations. Must be SECURITY INVOKER so current_user is the caller.
create function public.tera_is_privileged()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user in ('service_role', 'postgres', 'supabase_admin');
$$;

-- Rejects a write to a period that is sealed or has a pending report (SPEC 4.1).
create function public.tera_assert_period_writable(p_business_id uuid, p_period text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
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

-- transactions: period lock, server-side created_at, sample guard, correction target.
create function public.tera_transactions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  privileged boolean := public.tera_is_privileged();
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.businesses where id = old.business_id) then
      return old; -- cascade from deleting the business
    end if;
    perform public.tera_assert_period_writable(old.business_id, old.period);
    return old;
  end if;

  if tg_op = 'UPDATE' then
    perform public.tera_assert_period_writable(old.business_id, old.period);
    if new.business_id <> old.business_id then
      raise exception 'TERA_IMMUTABLE: business_id tidak boleh diubah';
    end if;
    -- created_at records when the server first saw the row; it never changes.
    new.created_at := old.created_at;
    if new.source is distinct from old.source and not privileged then
      raise exception 'TERA_SOURCE_LOCKED: sumber transaksi tidak boleh diubah';
    end if;
  else
    -- INSERT: created_at always comes from the server clock for clients (rule 5).
    if not privileged then
      new.created_at := now();
    end if;
    if new.source = 'sample' and not privileged then
      raise exception 'TERA_SAMPLE_FORBIDDEN: data contoh hanya dibuat oleh skrip seed';
    end if;
  end if;

  perform public.tera_assert_period_writable(new.business_id, new.period);

  if new.corrects_id is not null and not exists (
    select 1 from public.transactions
    where id = new.corrects_id and business_id = new.business_id
  ) then
    raise exception 'TERA_BAD_CORRECTION: transaksi yang dikoreksi tidak ditemukan pada usaha ini';
  end if;

  return new;
end;
$$;

create trigger transactions_guard
before insert or update or delete on public.transactions
for each row execute function public.tera_transactions_guard();

-- periods: a sealed period is final (BR-04). It cannot reopen or disappear.
create function public.tera_periods_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'sealed' then
    if tg_op = 'DELETE' then
      if not exists (select 1 from public.businesses where id = old.business_id) then
        return old; -- cascade from deleting the business
      end if;
      raise exception 'TERA_PERIOD_SEALED: periode % sudah disegel dan tidak bisa dihapus', old.period;
    end if;
    raise exception 'TERA_PERIOD_SEALED: periode % sudah disegel dan tidak bisa diubah', old.period;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger periods_guard
before update or delete on public.periods
for each row execute function public.tera_periods_guard();

-- audit_logs: append-only (rule 9). Update, truncate, and direct delete are rejected.
create function public.tera_audit_logs_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.businesses where id = old.business_id) then
    return old; -- cascade from deleting the business
  end if;
  raise exception 'TERA_AUDIT_APPEND_ONLY: audit_logs hanya boleh ditambah';
end;
$$;

create trigger audit_logs_guard
before update or delete on public.audit_logs
for each row execute function public.tera_audit_logs_guard();

create function public.tera_audit_logs_no_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'TERA_AUDIT_APPEND_ONLY: audit_logs tidak boleh dikosongkan';
end;
$$;

create trigger audit_logs_no_truncate
before truncate on public.audit_logs
for each statement execute function public.tera_audit_logs_no_truncate();

-- Writes every transaction change to audit_logs (rule 9), whatever path made the change.
-- SECURITY DEFINER so clients need no insert right on audit_logs.
create function public.tera_audit_transactions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.businesses where id = old.business_id) then
      return null; -- business is being deleted; nothing left to audit
    end if;
    insert into public.audit_logs (business_id, actor_id, action, entity, entity_id, before, after)
    values (old.business_id, auth.uid(), 'trx_delete', 'transactions', old.id::text, to_jsonb(old), null);
    return null;
  end if;

  if tg_op = 'INSERT' then
    v_action := 'trx_create';
    insert into public.audit_logs (business_id, actor_id, action, entity, entity_id, before, after)
    values (new.business_id, auth.uid(), v_action, 'transactions', new.id::text, null, to_jsonb(new));
    return null;
  end if;

  v_action := case
    when old.status = 'draft' and new.status = 'confirmed' then 'trx_confirm'
    else 'trx_update'
  end;
  insert into public.audit_logs (business_id, actor_id, action, entity, entity_id, before, after)
  values (new.business_id, auth.uid(), v_action, 'transactions', new.id::text, to_jsonb(old), to_jsonb(new));
  return null;
end;
$$;

create trigger transactions_audit
after insert or update or delete on public.transactions
for each row execute function public.tera_audit_transactions();

-- Writes share token creation and revocation to audit_logs (SPEC 10.1).
create function public.tera_audit_share_tokens()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business_id uuid;
begin
  select business_id into v_business_id from public.reports where id = new.report_id;
  if v_business_id is null then
    return null;
  end if;
  if tg_op = 'INSERT' then
    insert into public.audit_logs (business_id, actor_id, action, entity, entity_id, before, after)
    values (v_business_id, auth.uid(), 'token_create', 'share_tokens', new.id::text, null,
            jsonb_build_object('report_id', new.report_id, 'expires_at', new.expires_at));
  elsif old.revoked_at is null and new.revoked_at is not null then
    insert into public.audit_logs (business_id, actor_id, action, entity, entity_id, before, after)
    values (v_business_id, auth.uid(), 'token_revoke', 'share_tokens', new.id::text,
            jsonb_build_object('revoked_at', null), jsonb_build_object('revoked_at', new.revoked_at));
  end if;
  return null;
end;
$$;

create trigger share_tokens_audit
after insert or update on public.share_tokens
for each row execute function public.tera_audit_share_tokens();
