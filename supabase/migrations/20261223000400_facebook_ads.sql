-- Facebook and Instagram ads (Meta Marketing API, read only). Members read; only the server sync writes.

create table public.meta_ads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  external_id text not null check (char_length(external_id) between 1 and 40),
  name text not null check (char_length(name) <= 300),
  campaign_external_id text not null default '',
  campaign_name text not null default '' check (char_length(campaign_name) <= 300),
  adset_name text check (char_length(adset_name) <= 300),
  status text not null default 'UNKNOWN',
  objective text,
  -- What this ad is optimized for, in our words. Ads are only compared with ads of the same type.
  result_type text not null default 'none' check (result_type in ('lead', 'message', 'call', 'purchase', 'landing_page_view', 'link_click', 'engagement', 'thruplay', 'none')),
  creative_type text not null default 'other' check (creative_type in ('video', 'image', 'other')),
  thumbnail_url text check (thumbnail_url like 'https://%' and char_length(thumbnail_url) <= 2000),
  -- Times the average person saw the ad. Not a sum of days, so it is read from Meta for each window.
  frequency_7d numeric(8, 2),
  frequency_prev_7d numeric(8, 2),
  created_at timestamptz not null default now(),
  unique (company_id, external_id),
  unique (company_id, id)
);

create table public.meta_ad_daily (
  company_id uuid not null,
  ad_id uuid not null,
  stat_date date not null,
  spend numeric(14, 2) not null default 0 check (spend >= 0),
  impressions bigint not null default 0 check (impressions >= 0),
  link_clicks bigint not null default 0 check (link_clicks >= 0),
  leads numeric(14, 2) not null default 0,
  results numeric(14, 2) not null default 0,
  result_value numeric(14, 2) not null default 0,
  video_starts bigint not null default 0,
  video_3s bigint not null default 0,
  video_thruplays bigint not null default 0,
  video_p25 bigint not null default 0,
  video_p50 bigint not null default 0,
  video_p75 bigint not null default 0,
  video_p100 bigint not null default 0,
  watch_seconds numeric(16, 2) not null default 0,
  primary key (ad_id, stat_date),
  foreign key (company_id, ad_id) references public.meta_ads (company_id, id) on delete cascade
);
create index meta_ad_daily_company_date_idx on public.meta_ad_daily (company_id, stat_date);
create index meta_ad_daily_company_ad_idx on public.meta_ad_daily (company_id, ad_id);

create table public.meta_dimension_daily (
  company_id uuid not null references public.companies (id) on delete cascade,
  stat_date date not null,
  dimension text not null check (dimension in ('placement', 'device', 'age', 'gender')),
  value text not null check (char_length(value) <= 120),
  spend numeric(14, 2) not null default 0,
  impressions bigint not null default 0,
  link_clicks bigint not null default 0,
  leads numeric(14, 2) not null default 0,
  primary key (company_id, stat_date, dimension, value)
);

-- People reached cannot be added up over days (the same person counts once), so Meta's own total is stored per window.
create table public.meta_reach (
  company_id uuid not null references public.companies (id) on delete cascade,
  range_key text not null check (range_key in ('7d', '30d', '90d', 'ytd')),
  through date not null,
  reach bigint not null default 0,
  frequency numeric(8, 2) not null default 0,
  primary key (company_id, range_key)
);

do $$
declare t text;
begin
  foreach t in array array['meta_ads', 'meta_ad_daily', 'meta_dimension_daily', 'meta_reach'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select private.is_member(company_id)))', t || '_select', t);
  end loop;
end $$;

create function public.meta_ad_totals(p_company uuid, p_from date, p_to date)
returns table (ad_id uuid, spend numeric, impressions bigint, link_clicks bigint, leads numeric, results numeric, result_value numeric,
  video_starts bigint, video_3s bigint, video_thruplays bigint, video_p25 bigint, video_p50 bigint, video_p75 bigint, video_p100 bigint, watch_seconds numeric)
language sql stable security invoker set search_path = ''
as $$
  select d.ad_id, sum(d.spend), sum(d.impressions)::bigint, sum(d.link_clicks)::bigint, sum(d.leads), sum(d.results), sum(d.result_value),
    sum(d.video_starts)::bigint, sum(d.video_3s)::bigint, sum(d.video_thruplays)::bigint, sum(d.video_p25)::bigint, sum(d.video_p50)::bigint,
    sum(d.video_p75)::bigint, sum(d.video_p100)::bigint, sum(d.watch_seconds)
  from public.meta_ad_daily d
  where d.company_id = p_company and d.stat_date between p_from and p_to
  group by d.ad_id
$$;

create function public.meta_trend(p_company uuid, p_from date, p_to date)
returns table (stat_date date, spend numeric, leads numeric)
language sql stable security invoker set search_path = ''
as $$
  select d.stat_date, sum(d.spend), sum(d.leads)
  from public.meta_ad_daily d
  where d.company_id = p_company and d.stat_date between p_from and p_to
  group by d.stat_date order by d.stat_date
$$;

create function public.meta_breakdown(p_company uuid, p_from date, p_to date)
returns table (dimension text, value text, spend numeric, impressions bigint, link_clicks bigint, leads numeric)
language sql stable security invoker set search_path = ''
as $$
  select d.dimension, d.value, sum(d.spend), sum(d.impressions)::bigint, sum(d.link_clicks)::bigint, sum(d.leads)
  from public.meta_dimension_daily d
  where d.company_id = p_company and d.stat_date between p_from and p_to
  group by d.dimension, d.value order by sum(d.spend) desc
$$;
revoke execute on function public.meta_ad_totals(uuid, date, date), public.meta_trend(uuid, date, date), public.meta_breakdown(uuid, date, date) from public, anon;
grant execute on function public.meta_ad_totals(uuid, date, date), public.meta_trend(uuid, date, date), public.meta_breakdown(uuid, date, date) to authenticated, service_role;

-- Company finances now count Facebook spend from the ad account too.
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
  union all
  select date_trunc('month', m.stat_date)::date, 'ad_spend', 'Facebook ads', sum(m.spend), count(*)
    from public.meta_ad_daily m
    where m.company_id = p_company and m.stat_date between p_from and p_to
    group by 1
    having sum(m.spend) > 0
$$;

create or replace function public.finance_budgets(p_company uuid, p_from date, p_to date)
returns table (id uuid, campaign_id uuid, label text, period_month date, budget numeric, spent numeric)
language sql stable security invoker set search_path = ''
as $$
  select b.id, b.campaign_id, b.label, b.period_month, b.amount,
    case
      when b.campaign_id is not null then coalesce((
        select sum(a.spend) from public.ad_daily_stats a
        where a.company_id = b.company_id and a.campaign_id = b.campaign_id
          and a.stat_date >= b.period_month and a.stat_date < b.period_month + interval '1 month'), 0)
      else coalesce(
        (select nullif(sum(a.spend), 0) from public.ad_daily_stats a
          where lower(b.label) = 'google ads' and a.company_id = b.company_id
            and a.stat_date >= b.period_month and a.stat_date < b.period_month + interval '1 month'),
        (select nullif(sum(m.spend), 0) from public.meta_ad_daily m
          where lower(b.label) = 'facebook ads' and m.company_id = b.company_id
            and m.stat_date >= b.period_month and m.stat_date < b.period_month + interval '1 month'),
        (select sum(e.amount) from public.expenses e
          where e.company_id = b.company_id and lower(e.category) = lower(b.label)
            and e.spent_on >= b.period_month and e.spent_on < b.period_month + interval '1 month'), 0)
    end
  from public.budgets b
  where b.company_id = p_company and b.period_month between p_from and p_to
$$;
