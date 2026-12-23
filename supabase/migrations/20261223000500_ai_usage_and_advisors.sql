-- AI cost log with a monthly limit, new advisors, and what the email job needs to remember.

create table public.ai_usage (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  agent text not null check (agent in ('ask_ai', 'strategist')),
  model text not null check (char_length(model) between 1 and 80),
  input_tokens integer not null check (input_tokens >= 0),
  output_tokens integer not null check (output_tokens >= 0),
  -- Estimated from list prices. The Anthropic Console has the real bill.
  cost_usd numeric(10, 6) not null check (cost_usd between 0 and 20),
  created_at timestamptz not null default now()
);
create index ai_usage_company_created_idx on public.ai_usage (company_id, created_at desc);
create index ai_usage_user_idx on public.ai_usage (user_id);

alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from public, anon, authenticated;
-- Rows can be added and read, never changed or removed, so the log stays honest.
grant select on public.ai_usage to authenticated;
grant insert (company_id, agent, model, input_tokens, output_tokens, cost_usd) on public.ai_usage to authenticated;
grant select, insert, delete on public.ai_usage to service_role;
create policy ai_usage_select on public.ai_usage for select to authenticated
  using ((select private.is_member(company_id)));
create policy ai_usage_insert on public.ai_usage for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_member(company_id)));

-- 0 turns Claude off. The Owner-only update policy on companies already covers this column.
alter table public.companies add column ai_monthly_cap numeric(8, 2) not null default 10 check (ai_monthly_cap between 0 and 1000);
grant update (ai_monthly_cap) on public.companies to authenticated;

create function public.ai_budget(p_company uuid)
returns table (cap numeric, spent numeric, analyses_today bigint)
language sql stable security invoker set search_path = ''
as $$
  select c.ai_monthly_cap,
    coalesce((select sum(u.cost_usd) from public.ai_usage u where u.company_id = c.id and u.created_at >= date_trunc('month', now())), 0),
    (select count(*) from public.ai_usage u where u.company_id = c.id and u.agent = 'strategist' and u.created_at >= now() - interval '1 day')
  from public.companies c where c.id = p_company
$$;

-- Which sources bring people who pay. Counts only: no names, emails or phone numbers.
create function public.lead_quality(p_company uuid, p_from date, p_to date)
returns table (source text, contacts bigint, paying bigint, income numeric)
language sql stable security invoker set search_path = ''
as $$
  with people as (
    select k.source as src, k.stage as stage, k.lifetime_value as ltv,
      coalesce((select sum(p.amount) from public.payments p where p.company_id = k.company_id and p.contact_id = k.id and p.livemode and p.currency = 'usd'), 0) as paid
    from public.contacts k
    join public.companies c on c.id = k.company_id
    where k.company_id = p_company
      and k.created_at >= (p_from::timestamp at time zone c.timezone)
      and k.created_at < ((p_to + 1)::timestamp at time zone c.timezone)
  )
  select src, count(*), count(*) filter (where paid > 0 or ltv > 0 or stage = 'customer'), sum(greatest(paid, ltv))
  from people group by src
$$;
revoke execute on function public.ai_budget(uuid), public.lead_quality(uuid, date, date) from public, anon;
grant execute on function public.ai_budget(uuid), public.lead_quality(uuid, date, date) to authenticated, service_role;

alter table public.agent_runs drop constraint agent_runs_agent_check;
alter table public.agent_runs add constraint agent_runs_agent_check check (agent in ('budget_advisor', 'ads_analyst', 'anomaly_watcher', 'weekly_briefing', 'crm_segmenter', 'ask_ai', 'creative_analyst', 'channel_advisor', 'quarter_planner', 'lead_quality', 'strategist'));
alter table public.recommendations drop constraint recommendations_agent_check;
alter table public.recommendations add constraint recommendations_agent_check check (agent in ('budget_advisor', 'ads_analyst', 'weekly_briefing', 'crm_segmenter', 'creative_analyst', 'channel_advisor', 'quarter_planner', 'lead_quality', 'strategist'));
alter table public.recommendations drop constraint recommendations_kind_check;
alter table public.recommendations add constraint recommendations_kind_check check (kind in ('increase', 'hold', 'reduce', 'finding', 'segment', 'briefing', 'plan'));

-- Emails: each person opts in, and nothing is sent twice.
alter table public.notification_prefs
  add column alert_emails boolean not null default false,
  add column last_briefing_on date;
alter table public.alerts add column emailed_at timestamptz;
