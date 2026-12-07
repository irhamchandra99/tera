-- Tera schema (SPEC bagian 4, 3.0). Tables, columns, and check constraints only.
-- Triggers are in 0002, Row Level Security in 0003.

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text,
  -- Opening cash before the first transaction (SPEC 16.2). Not hashed.
  opening_cash bigint not null default 0
    check (opening_cash >= 0 and opening_cash <= 1000000000000),
  created_at timestamptz not null default now()
);
create index businesses_owner_id_idx on public.businesses (owner_id);

create table public.periods (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'open' check (status in ('open', 'sealed')),
  sealed_at timestamptz,
  unique (business_id, period),
  check ((status = 'sealed') = (sealed_at is not null))
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  trx_date date not null,
  type text not null check (type in ('in', 'out', 'prive')),
  channel text not null default 'cash' check (channel in ('cash', 'qris', 'transfer')),
  item text not null,
  quantity int check (quantity is null or quantity >= 1),
  -- Upper bound keeps the value a safe JavaScript integer (SPEC 3.0).
  amount bigint not null check (amount >= 0 and amount <= 1000000000000),
  -- 'sample' only from the seed script (service role), enforced by trigger (BR-12).
  source text not null default 'manual' check (source in ('manual', 'voice', 'sample')),
  status text not null default 'confirmed' check (status in ('draft', 'confirmed')),
  corrects_id uuid references public.transactions(id),
  note text,
  -- Millisecond precision, same as the canonical format (SPEC 3.0). Filled by the server.
  created_at timestamptz(3) not null default now(),
  constraint transactions_period_matches_trx_date check (
    period = lpad(extract(year from trx_date)::int::text, 4, '0')
      || '-' || lpad(extract(month from trx_date)::int::text, 2, '0')
  )
);
create index transactions_business_period_date_idx on public.transactions (business_id, period, trx_date);
create index transactions_corrects_id_idx on public.transactions (corrects_id) where corrects_id is not null;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  doc_id text not null unique check (doc_id ~ '^TERA-[A-Z0-9]{8}$'),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null default 'monthly' check (kind in ('monthly', 'annual')),
  -- 'YYYY-MM' for monthly, 'YYYY' for annual.
  period text not null,
  -- Null = full period or year; otherwise the seal date when sealed early (SPEC 3.3, 3.8). Hashed.
  covered_until date,
  data_hash text not null check (data_hash ~ '^[0-9a-f]{64}$'),
  file_hash text not null check (file_hash ~ '^[0-9a-f]{64}$'),
  file_path text not null,
  -- Saved before waiting for the receipt (SPEC 5 step 7); replaced on resend (5.2).
  tx_hash text not null check (tx_hash ~ '^0x[0-9a-f]{64}$'),
  -- Time the transaction was last sent; basis for the resend timeout (5.2).
  submitted_at timestamptz not null default now(),
  seal_mode text not null default 'contract' check (seal_mode in ('contract', 'tx-data')),
  status text not null default 'pending' check (status in ('pending', 'sealed')),
  sealed_at timestamptz,
  unique (business_id, period),
  check (
    (kind = 'monthly' and period ~ '^\d{4}-(0[1-9]|1[0-2])$')
    or (kind = 'annual' and period ~ '^\d{4}$')
  ),
  check (
    covered_until is null
    or (kind = 'monthly' and period = lpad(extract(year from covered_until)::int::text, 4, '0')
          || '-' || lpad(extract(month from covered_until)::int::text, 2, '0'))
    or (kind = 'annual' and period = lpad(extract(year from covered_until)::int::text, 4, '0'))
  ),
  check ((status = 'sealed') = (sealed_at is not null))
);

create table public.daily_hashes (
  business_id uuid not null references public.businesses(id) on delete cascade,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  trx_date date not null,
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  -- Genesis string for day 1, otherwise the previous day's hash (SPEC 3.2).
  prev_hash text not null,
  primary key (business_id, trx_date)
);

create table public.share_tokens (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  -- sha256 of the token; the raw token is never stored (SPEC 7).
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index share_tokens_report_id_idx on public.share_tokens (report_id);

-- Append-only (trigger in 0002). Rows go away only when their business is deleted.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_id uuid,
  action text not null check (action in (
    'trx_create', 'trx_update', 'trx_delete', 'trx_confirm',
    'period_seal', 'year_seal', 'token_create', 'token_revoke'
  )),
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_business_created_idx on public.audit_logs (business_id, created_at);
