-- Phase 4: contacts (PII split into its own table), events, segments, deals.
-- Phase 5: flows (campaign automations as definitions) and notification preferences.
-- PII (name, email, phone) lives in contact_pii, readable only by owner and marketer:
-- a Viewer cannot read it even by calling the API directly.

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  source text not null default '(direct) / (none)' check (char_length(source) <= 200),
  stage text not null default 'lead' check (stage in ('lead', 'qualified', 'customer', 'at_risk')),
  lifetime_value numeric(14, 2) not null default 0 check (lifetime_value >= 0),
  last_activity_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, id)
);
create index contacts_company_stage_idx on public.contacts (company_id, stage);
create index contacts_created_by_idx on public.contacts (created_by);

create table public.contact_pii (
  contact_id uuid primary key,
  company_id uuid not null,
  full_name text not null check (char_length(full_name) between 1 and 200),
  email text check (char_length(email) <= 320 and (email is null or email = lower(email))),
  phone text check (char_length(phone) <= 40),
  foreign key (company_id, contact_id) references public.contacts (company_id, id) on delete cascade
);
create unique index contact_pii_email_idx on public.contact_pii (company_id, email) where email is not null;
create index contact_pii_company_idx on public.contact_pii (company_id, contact_id);

create table public.contact_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  contact_id uuid not null,
  event_type text not null check (event_type in ('ad_click', 'visit', 'email_open', 'inquiry', 'order', 'note')),
  occurred_at timestamptz not null default now(),
  value numeric(14, 2) not null default 0 check (value >= 0),
  note text check (char_length(note) <= 500),
  foreign key (company_id, contact_id) references public.contacts (company_id, id) on delete cascade
);
create index contact_events_contact_idx on public.contact_events (company_id, contact_id, occurred_at desc);

create table public.segments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 300),
  -- Array of {field, op, value}; all conditions must match. Validated in the app.
  rules jsonb not null check (jsonb_typeof(rules) = 'array' and jsonb_array_length(rules) between 1 and 10),
  ai_suggested boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, name),
  unique (company_id, id)
);
create index segments_created_by_idx on public.segments (created_by);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  contact_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  stage text not null default 'new' check (stage in ('new', 'qualified', 'proposal', 'won', 'lost')),
  amount numeric(14, 2) not null default 0 check (amount >= 0),
  owner_id uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  foreign key (company_id, contact_id) references public.contacts (company_id, id) on delete set null (contact_id)
);
create index deals_company_stage_idx on public.deals (company_id, stage);
create index deals_contact_idx on public.deals (company_id, contact_id);
create index deals_owner_idx on public.deals (owner_id);

create table public.flows (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  segment_id uuid,
  -- Ordered steps: {type: 'wait'|'email'|'task', ...}. Validated in the app.
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 20),
  status text not null default 'draft' check (status in ('draft', 'live', 'paused')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (company_id, segment_id) references public.segments (company_id, id) on delete set null (segment_id)
);
create index flows_company_idx on public.flows (company_id);
create index flows_segment_idx on public.flows (company_id, segment_id);
create index flows_created_by_idx on public.flows (created_by);

create table public.notification_prefs (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  alerts_in_app boolean not null default true,
  weekly_briefing_email boolean not null default false,
  primary key (company_id, user_id)
);
create index notification_prefs_user_idx on public.notification_prefs (user_id);

alter table public.contacts enable row level security;
alter table public.contact_pii enable row level security;
alter table public.contact_events enable row level security;
alter table public.segments enable row level security;
alter table public.deals enable row level security;
alter table public.flows enable row level security;
alter table public.notification_prefs enable row level security;

revoke all on public.contacts, public.contact_pii, public.contact_events, public.segments, public.deals,
  public.flows, public.notification_prefs from public, anon, authenticated;
grant select, insert, update, delete on public.contacts, public.contact_pii, public.contact_events,
  public.segments, public.deals, public.flows to authenticated;
grant select, insert, update, delete on public.notification_prefs to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['contacts', 'contact_events', 'segments', 'deals', 'flows'] loop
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
  -- PII: owner and marketer only, for every operation including reads.
  foreach t in array array['contact_pii'] loop
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select private.has_role(company_id, array[''owner'',''marketer'']::public.app_role[]))) with check ((select private.has_role(company_id, array[''owner'',''marketer'']::public.app_role[])))',
      t || '_all', t);
  end loop;
end $$;

create policy notification_prefs_own on public.notification_prefs for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_member(company_id)))
  with check (user_id = (select auth.uid()) and (select private.is_member(company_id)));

-- A new event moves the contact's last activity forward.
create function private.touch_contact_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.contacts
     set last_activity_at = greatest(coalesce(last_activity_at, new.occurred_at), new.occurred_at)
   where id = new.contact_id and company_id = new.company_id;
  return new;
end;
$$;
revoke execute on function private.touch_contact_activity() from public, anon, authenticated;
create trigger contact_events_touch after insert on public.contact_events
  for each row execute function private.touch_contact_activity();

-- Audit: segment/flow/deal/contact changes (ids only, no PII).
create trigger segments_audit after insert or update or delete on public.segments
  for each row execute function private.audit_row();
create trigger flows_audit after insert or update or delete on public.flows
  for each row execute function private.audit_row();
create trigger deals_audit after insert or update or delete on public.deals
  for each row execute function private.audit_row();
