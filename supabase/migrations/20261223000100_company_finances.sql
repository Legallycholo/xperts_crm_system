-- Company finances: month / quarter / year totals straight from the database, so there is no history limit.
-- Both functions run as the caller (security invoker), so row-level security decides what is counted.

-- How money outside Stripe was received. Stripe payments get their own table.
alter table public.revenue_entries
  add column method text not null default 'other' check (method in ('cash', 'check', 'other'));

-- One row per month, kind and label between two dates (inclusive).
-- kind: 'income' (label = method), 'cost' (label = category), 'ad_spend' (label = platform, read from the ad account).
create function public.finance_lines(p_company uuid, p_from date, p_to date)
returns table (month date, kind text, label text, amount numeric, entries bigint)
language sql stable security invoker set search_path = ''
as $$
  select date_trunc('month', r.earned_on)::date, 'income', r.method, sum(r.amount), count(*)
    from public.revenue_entries r
    where r.company_id = p_company and r.earned_on between p_from and p_to
    group by 1, 3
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

-- Budget lines in a period with what was really spent in each line's month.
-- A campaign line reads that campaign's ad spend; 'Google Ads' reads the ad account when it has data for the month;
-- any other label reads expenses in the category with the same name.
create function public.finance_budgets(p_company uuid, p_from date, p_to date)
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
        (select sum(e.amount) from public.expenses e
          where e.company_id = b.company_id and lower(e.category) = lower(b.label)
            and e.spent_on >= b.period_month and e.spent_on < b.period_month + interval '1 month'), 0)
    end
  from public.budgets b
  where b.company_id = p_company and b.period_month between p_from and p_to
$$;

revoke execute on function public.finance_lines(uuid, date, date), public.finance_budgets(uuid, date, date) from public, anon;
grant execute on function public.finance_lines(uuid, date, date), public.finance_budgets(uuid, date, date) to authenticated, service_role;
