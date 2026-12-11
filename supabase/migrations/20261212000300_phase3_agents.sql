-- Phase 3: AI agent runs, recommendations (need human approval) and alerts.
-- Every run is logged. Owner/marketer run agents and approve recommendations.
-- Any member can ask the AI a question (logged under their own user id).

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  agent text not null check (agent in ('budget_advisor', 'ads_analyst', 'anomaly_watcher', 'weekly_briefing', 'crm_segmenter', 'ask_ai')),
  status text not null default 'success' check (status in ('success', 'error')),
  triggered_by uuid default auth.uid() references auth.users (id) on delete set null,
  range_key text check (char_length(range_key) <= 10),
  data_through date,
  model text check (char_length(model) <= 80),
  input_summary jsonb not null default '{}'::jsonb check (pg_column_size(input_summary) <= 16384),
  output jsonb not null default '{}'::jsonb check (pg_column_size(output) <= 65536),
  error text check (char_length(error) <= 500),
  created_at timestamptz not null default now()
);
create index agent_runs_company_created_idx on public.agent_runs (company_id, created_at desc);
create index agent_runs_triggered_by_idx on public.agent_runs (triggered_by);

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  run_id uuid references public.agent_runs (id) on delete set null,
  agent text not null check (agent in ('budget_advisor', 'ads_analyst', 'weekly_briefing', 'crm_segmenter')),
  kind text not null check (kind in ('increase', 'hold', 'reduce', 'finding', 'segment', 'briefing')),
  subject text not null check (char_length(subject) between 1 and 300),
  body text not null check (char_length(body) <= 2000),
  figures jsonb not null default '{}'::jsonb check (pg_column_size(figures) <= 8192),
  status text not null default 'pending' check (status in ('pending', 'approved', 'dismissed', 'superseded')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index recommendations_company_status_idx on public.recommendations (company_id, status, created_at desc);
create index recommendations_run_idx on public.recommendations (run_id);
create index recommendations_decided_by_idx on public.recommendations (decided_by);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  dedupe_key text not null check (char_length(dedupe_key) <= 200),
  severity text not null check (severity in ('info', 'warning', 'critical')),
  title text not null check (char_length(title) between 1 and 200),
  body text not null check (char_length(body) <= 1000),
  metric text check (char_length(metric) <= 60),
  data_date date,
  dismissed_at timestamptz,
  dismissed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, dedupe_key)
);
create index alerts_company_open_idx on public.alerts (company_id, created_at desc) where dismissed_at is null;
create index alerts_dismissed_by_idx on public.alerts (dismissed_by);

alter table public.agent_runs enable row level security;
alter table public.recommendations enable row level security;
alter table public.alerts enable row level security;

revoke all on public.agent_runs, public.recommendations, public.alerts from public, anon, authenticated;
grant select, insert on public.agent_runs to authenticated;
grant select, insert on public.recommendations to authenticated;
grant update (status, decided_by, decided_at) on public.recommendations to authenticated;
grant select, insert on public.alerts to authenticated;
grant update (dismissed_at, dismissed_by) on public.alerts to authenticated;

-- agent_runs: owner/marketer see all runs; viewers see only their own questions.
create policy agent_runs_select on public.agent_runs for select to authenticated
  using (
    (select private.has_role(company_id, array['owner','marketer']::public.app_role[]))
    or (triggered_by = (select auth.uid()) and (select private.is_member(company_id)))
  );
create policy agent_runs_insert on public.agent_runs for insert to authenticated
  with check (
    triggered_by = (select auth.uid())
    and (
      (select private.has_role(company_id, array['owner','marketer']::public.app_role[]))
      or (agent = 'ask_ai' and (select private.is_member(company_id)))
    )
  );

create policy recommendations_select on public.recommendations for select to authenticated
  using ((select private.is_member(company_id)));
create policy recommendations_insert on public.recommendations for insert to authenticated
  with check ((select private.has_role(company_id, array['owner','marketer']::public.app_role[])) and status = 'pending');
create policy recommendations_update on public.recommendations for update to authenticated
  using ((select private.has_role(company_id, array['owner','marketer']::public.app_role[])))
  with check (
    (select private.has_role(company_id, array['owner','marketer']::public.app_role[]))
    and (decided_by is null or decided_by = (select auth.uid()))
  );

create policy alerts_select on public.alerts for select to authenticated
  using ((select private.is_member(company_id)));
create policy alerts_insert on public.alerts for insert to authenticated
  with check ((select private.has_role(company_id, array['owner','marketer']::public.app_role[])));
create policy alerts_update on public.alerts for update to authenticated
  using ((select private.has_role(company_id, array['owner','marketer']::public.app_role[])))
  with check (
    (select private.has_role(company_id, array['owner','marketer']::public.app_role[]))
    and (dismissed_by is null or dismissed_by = (select auth.uid()))
  );

-- Approvals and dismissals are audited.
create function private.audit_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status in ('approved', 'dismissed') then
    insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
    values (new.company_id, (select auth.uid()), 'recommendation.' || new.status, 'recommendation', new.id::text,
            jsonb_build_object('agent', new.agent, 'kind', new.kind));
  end if;
  return new;
end;
$$;
revoke execute on function private.audit_decision() from public, anon, authenticated;
create trigger recommendations_audit after update of status on public.recommendations
  for each row execute function private.audit_decision();
