-- Stripe, read only. The app copies Stripe balance transactions into public.payments and never writes to Stripe.
-- No names, emails or phone numbers are stored here: matching to a contact happens on the server.

alter table public.integrations drop constraint integrations_provider_check;
alter table public.integrations add constraint integrations_provider_check check (provider in ('ga4', 'google_ads', 'stripe', 'meta_ads'));
alter table public.sync_runs drop constraint sync_runs_provider_check;
alter table public.sync_runs add constraint sync_runs_provider_check check (provider in ('ga4', 'google_ads', 'stripe', 'meta_ads', 'csv_import'));

alter table public.integrations
  add column test_mode boolean not null default false,
  add column webhook_ready boolean not null default false,
  -- Where a long first import stopped, so the next run continues instead of starting over.
  add column sync_cursor text check (char_length(sync_cursor) <= 200),
  add column backfill_done boolean not null default false;

-- Lets a person confirm that a hand-entered payment is not the same money as a Stripe payment.
alter table public.revenue_entries add column duplicate_checked boolean not null default false;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  stripe_id text not null check (char_length(stripe_id) <= 100),
  charge_id text check (char_length(charge_id) <= 100),
  customer_id text check (char_length(customer_id) <= 100),
  kind text not null check (kind in ('payment', 'refund', 'dispute', 'adjustment', 'fee')),
  -- Signed: money in is positive; refunds, lost disputes and standalone fees are negative.
  amount numeric(14, 2) not null,
  fee numeric(14, 2) not null default 0,
  net numeric(14, 2) not null,
  currency text not null check (char_length(currency) = 3 and currency = lower(currency)),
  livemode boolean not null,
  paid_at timestamptz not null,
  contact_id uuid,
  contact_link text check (contact_link in ('auto', 'manual')),
  created_at timestamptz not null default now(),
  unique (company_id, stripe_id),
  foreign key (company_id, contact_id) references public.contacts (company_id, id) on delete set null (contact_id)
);
create index payments_company_paid_idx on public.payments (company_id, paid_at desc);
create index payments_contact_idx on public.payments (company_id, contact_id) where contact_id is not null;
create index payments_charge_idx on public.payments (company_id, charge_id) where charge_id is not null;

alter table public.payments enable row level security;
revoke all on public.payments from public, anon, authenticated;
grant select on public.payments to authenticated;
-- People can only say whose payment it was. Amounts come from Stripe and cannot be edited.
grant update (contact_id, contact_link) on public.payments to authenticated;
grant select, insert, update, delete on public.payments to service_role;

create policy payments_select on public.payments for select to authenticated
  using ((select private.is_member(company_id)));
create policy payments_link on public.payments for update to authenticated
  using ((select private.has_role(company_id, array['owner','marketer']::public.app_role[])))
  with check ((select private.has_role(company_id, array['owner','marketer']::public.app_role[])));

-- Same shape as before, now with Stripe. Money in is after refunds and disputes; fees are a cost.
-- Test-mode rows and other currencies are never counted. Days follow the company's time zone.
create or replace function public.finance_lines(p_company uuid, p_from date, p_to date)
returns table (month date, kind text, label text, amount numeric, entries bigint)
language sql stable security invoker set search_path = ''
as $$
  with s as (
    select date_trunc('month', p.paid_at at time zone c.timezone)::date as m, p.kind as k, p.amount as a, p.fee as f
    from public.payments p
    join public.companies c on c.id = p.company_id
    where p.company_id = p_company and p.livemode and p.currency = 'usd'
      and p.paid_at >= (p_from::timestamp at time zone c.timezone)
      and p.paid_at < ((p_to + 1)::timestamp at time zone c.timezone)
  )
  select date_trunc('month', r.earned_on)::date, 'income', r.method, sum(r.amount), count(*)
    from public.revenue_entries r
    where r.company_id = p_company and r.earned_on between p_from and p_to
    group by 1, 3
  union all
  select s.m, 'income', 'stripe', sum(s.a), count(*) from s where s.k <> 'fee' group by 1
  union all
  select s.m, 'cost', 'Stripe fees', sum(s.f - case when s.k = 'fee' then s.a else 0 end), count(*) from s
    group by 1
    having sum(s.f - case when s.k = 'fee' then s.a else 0 end) <> 0
  union all
  select date_trunc('month', e.spent_on)::date, 'cost', min(e.category), sum(e.amount), count(*)
    from public.expenses e
    where e.company_id = p_company and e.spent_on between p_from and p_to
    group by 1, lower(e.category)
  union all
  select date_trunc('month', a.stat_date)::date, 'ad_spend', 'Google Ads', sum(a.spend), count(*)
    from public.ad_daily_stats a
    where a.company_id = p_company and a.stat_date between p_from and p_to
    group by 1
    having sum(a.spend) > 0
$$;

-- Hand-entered money that may already be counted from Stripe: same amount, within 3 days, not yet confirmed.
create function public.finance_possible_duplicates(p_company uuid)
returns table (entry_id uuid, earned_on date, source text, method text, amount numeric, stripe_paid_on date)
language sql stable security invoker set search_path = ''
as $$
  select r.id, r.earned_on, r.source, r.method, r.amount, min((p.paid_at at time zone c.timezone)::date)
  from public.revenue_entries r
  join public.companies c on c.id = r.company_id
  join public.payments p on p.company_id = r.company_id and p.kind = 'payment' and p.livemode and p.currency = 'usd'
    and p.amount = r.amount
    and (p.paid_at at time zone c.timezone)::date between r.earned_on - 3 and r.earned_on + 3
  where r.company_id = p_company and not r.duplicate_checked
  group by r.id
  order by r.earned_on desc
  limit 100
$$;
revoke execute on function public.finance_possible_duplicates(uuid) from public, anon;
grant execute on function public.finance_possible_duplicates(uuid) to authenticated, service_role;
