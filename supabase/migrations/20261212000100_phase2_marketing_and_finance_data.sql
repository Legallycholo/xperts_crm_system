-- Phase 2: ads, analytics, finance and integration tables.
-- Reads: any member. Writes: owner and marketer (integrations: owner only).
-- Integration secrets are encrypted by the app and live in a table with NO client
-- grants at all: only the server-side secret key can read them.

-- ---------------------------------------------------------------- tables

create table public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  external_id text not null check (char_length(external_id) between 1 and 200),
  name text not null check (char_length(name) between 1 and 300),
  campaign_type text not null default 'Other' check (char_length(campaign_type) <= 60),
  status text not null default 'enabled' check (char_length(status) <= 30),
  created_at timestamptz not null default now(),
  unique (company_id, external_id),
  unique (company_id, id)
);

create table public.ad_daily_stats (
  company_id uuid not null,
  campaign_id uuid not null,
  stat_date date not null,
  impressions bigint not null default 0 check (impressions >= 0),
  clicks bigint not null default 0 check (clicks >= 0),
  spend numeric(14, 2) not null default 0 check (spend >= 0),
  conversions numeric(14, 2) not null default 0 check (conversions >= 0),
  conversion_value numeric(14, 2) not null default 0 check (conversion_value >= 0),
  primary key (campaign_id, stat_date),
  foreign key (company_id, campaign_id) references public.ad_campaigns (company_id, id) on delete cascade
);
create index ad_daily_stats_company_date_idx on public.ad_daily_stats (company_id, stat_date);

create table public.ad_dimension_daily (
  company_id uuid not null references public.companies (id) on delete cascade,
  stat_date date not null,
  dimension text not null check (dimension in ('device', 'location')),
  value text not null check (char_length(value) between 1 and 200),
  spend numeric(14, 2) not null default 0 check (spend >= 0),
  clicks bigint not null default 0 check (clicks >= 0),
  conversions numeric(14, 2) not null default 0 check (conversions >= 0),
  primary key (company_id, stat_date, dimension, value)
);

create table public.analytics_daily (
  company_id uuid not null references public.companies (id) on delete cascade,
  stat_date date not null,
  sessions bigint not null default 0 check (sessions >= 0),
  users bigint not null default 0 check (users >= 0),
  engaged_sessions bigint not null default 0 check (engaged_sessions >= 0),
  conversions numeric(14, 2) not null default 0 check (conversions >= 0),
  primary key (company_id, stat_date)
);

create table public.analytics_source_daily (
  company_id uuid not null references public.companies (id) on delete cascade,
  stat_date date not null,
  source_medium text not null check (char_length(source_medium) between 1 and 200),
  sessions bigint not null default 0 check (sessions >= 0),
  conversions numeric(14, 2) not null default 0 check (conversions >= 0),
  primary key (company_id, stat_date, source_medium)
);

create table public.analytics_page_daily (
  company_id uuid not null references public.companies (id) on delete cascade,
  stat_date date not null,
  landing_page text not null check (char_length(landing_page) between 1 and 500),
  sessions bigint not null default 0 check (sessions >= 0),
  conversions numeric(14, 2) not null default 0 check (conversions >= 0),
  primary key (company_id, stat_date, landing_page)
);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  campaign_id uuid,
  label text not null check (char_length(label) between 1 and 200),
  period_month date not null check (extract(day from period_month) = 1),
  amount numeric(14, 2) not null check (amount >= 0),
  updated_at timestamptz not null default now(),
  foreign key (company_id, campaign_id) references public.ad_campaigns (company_id, id) on delete cascade
);
create unique index budgets_unique_line_idx on public.budgets (company_id, period_month, coalesce(campaign_id::text, label));
create index budgets_campaign_idx on public.budgets (company_id, campaign_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  spent_on date not null,
  category text not null check (char_length(category) between 1 and 120),
  vendor text not null default '' check (char_length(vendor) <= 200),
  amount numeric(14, 2) not null check (amount >= 0),
  note text check (char_length(note) <= 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index expenses_company_date_idx on public.expenses (company_id, spent_on desc);
create index expenses_created_by_idx on public.expenses (created_by);

create table public.revenue_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  earned_on date not null,
  source text not null default '' check (char_length(source) <= 200),
  amount numeric(14, 2) not null check (amount >= 0),
  note text check (char_length(note) <= 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index revenue_company_date_idx on public.revenue_entries (company_id, earned_on desc);
create index revenue_created_by_idx on public.revenue_entries (created_by);

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  provider text not null check (provider in ('ga4', 'google_ads')),
  status text not null default 'connected' check (status in ('connected', 'needs_reauth', 'error', 'disconnected')),
  external_account_id text check (char_length(external_account_id) <= 100),
  external_account_name text check (char_length(external_account_name) <= 200),
  last_sync_at timestamptz,
  last_error text check (char_length(last_error) <= 500),
  created_at timestamptz not null default now(),
  unique (company_id, provider)
);

-- Encrypted refresh tokens. RLS on, no policies, no grants: server secret key only.
create table public.integration_secrets (
  integration_id uuid primary key references public.integrations (id) on delete cascade,
  secret_enc text not null,
  updated_at timestamptz not null default now()
);

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  provider text not null check (provider in ('ga4', 'google_ads', 'csv_import')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'success', 'error')),
  rows_written integer not null default 0,
  error text check (char_length(error) <= 500)
);
create index sync_runs_company_started_idx on public.sync_runs (company_id, started_at desc);

alter table public.ad_campaigns enable row level security;
alter table public.ad_daily_stats enable row level security;
alter table public.ad_dimension_daily enable row level security;
alter table public.analytics_daily enable row level security;
alter table public.analytics_source_daily enable row level security;
alter table public.analytics_page_daily enable row level security;
alter table public.budgets enable row level security;
alter table public.expenses enable row level security;
alter table public.revenue_entries enable row level security;
alter table public.integrations enable row level security;
alter table public.integration_secrets enable row level security;
alter table public.sync_runs enable row level security;

-- ---------------------------------------------------------------- grants

revoke all on public.ad_campaigns, public.ad_daily_stats, public.ad_dimension_daily, public.analytics_daily,
  public.analytics_source_daily, public.analytics_page_daily, public.budgets, public.expenses,
  public.revenue_entries, public.integrations, public.integration_secrets, public.sync_runs
  from public, anon, authenticated;

grant select, insert, update, delete on public.ad_campaigns, public.ad_daily_stats, public.ad_dimension_daily,
  public.analytics_daily, public.analytics_source_daily, public.analytics_page_daily, public.budgets,
  public.expenses, public.revenue_entries to authenticated;
grant select, update (status, external_account_name) on public.integrations to authenticated;
grant delete on public.integrations to authenticated;
grant select, insert on public.sync_runs to authenticated;
grant update (finished_at, status, rows_written, error) on public.sync_runs to authenticated;

-- ---------------------------------------------------------------- policies
-- One read policy and one write policy per table; write = owner or marketer.

do $$
declare
  t text;
begin
  foreach t in array array[
    'ad_campaigns', 'ad_daily_stats', 'ad_dimension_daily', 'analytics_daily', 'analytics_source_daily',
    'analytics_page_daily', 'budgets', 'expenses', 'revenue_entries'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select private.is_member(company_id)))',
      t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select private.has_role(company_id, array[''owner'',''marketer'']::public.app_role[])))',
      t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select private.has_role(company_id, array[''owner'',''marketer'']::public.app_role[]))) with check ((select private.has_role(company_id, array[''owner'',''marketer'']::public.app_role[])))',
      t || '_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select private.has_role(company_id, array[''owner'',''marketer'']::public.app_role[])))',
      t || '_delete', t);
  end loop;
end $$;

create policy integrations_select on public.integrations for select to authenticated
  using ((select private.is_member(company_id)));
create policy integrations_update on public.integrations for update to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])))
  with check ((select private.has_role(company_id, array['owner']::public.app_role[])));
create policy integrations_delete on public.integrations for delete to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])));

create policy sync_runs_select on public.sync_runs for select to authenticated
  using ((select private.is_member(company_id)));
create policy sync_runs_insert on public.sync_runs for insert to authenticated
  with check ((select private.has_role(company_id, array['owner','marketer']::public.app_role[])));
create policy sync_runs_update on public.sync_runs for update to authenticated
  using ((select private.has_role(company_id, array['owner','marketer']::public.app_role[])))
  with check ((select private.has_role(company_id, array['owner','marketer']::public.app_role[])));

-- ---------------------------------------------------------------- audit trail
-- Budget, expense, revenue and integration changes are written to the audit log
-- with only the amount (never free text) as detail.

create function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  cid uuid;
begin
  r := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  cid := (r ->> 'company_id')::uuid;
  if exists (select 1 from public.companies c where c.id = cid) then
    insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
    values (
      cid,
      (select auth.uid()),
      lower(tg_op),
      tg_table_name,
      r ->> 'id',
      case when r ? 'amount' then jsonb_build_object('amount', r -> 'amount') else '{}'::jsonb end
    );
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke execute on function private.audit_row() from public, anon, authenticated;

create trigger budgets_audit after insert or update or delete on public.budgets
  for each row execute function private.audit_row();
create trigger expenses_audit after insert or update or delete on public.expenses
  for each row execute function private.audit_row();
create trigger revenue_audit after insert or update or delete on public.revenue_entries
  for each row execute function private.audit_row();
create trigger integrations_audit after insert or update or delete on public.integrations
  for each row execute function private.audit_row();
