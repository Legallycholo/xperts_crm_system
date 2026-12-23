-- Leads: which conversions count, how many per day, and a website form that lands in the CRM.

create table public.conversion_actions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  source text not null check (source in ('google_ads', 'ga4', 'meta_ads')),
  external_id text not null check (char_length(external_id) between 1 and 200),
  name text not null check (char_length(name) between 1 and 200),
  label text not null check (char_length(label) between 1 and 120),
  kind text not null default 'other' check (kind in ('ad_call', 'site_call', 'form', 'purchase', 'other')),
  counts_as_lead boolean not null default false,
  -- False until a person has looked at our guess.
  confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, source, external_id),
  unique (company_id, id)
);

create table public.conversion_daily (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  action_id uuid not null,
  campaign_id uuid,
  stat_date date not null,
  conversions numeric(14, 2) not null default 0 check (conversions >= 0),
  value numeric(14, 2) not null default 0,
  unique nulls not distinct (action_id, campaign_id, stat_date),
  foreign key (company_id, action_id) references public.conversion_actions (company_id, id) on delete cascade,
  foreign key (campaign_id) references public.ad_campaigns (id) on delete cascade
);
create index conversion_daily_company_date_idx on public.conversion_daily (company_id, stat_date);
create index conversion_daily_action_idx on public.conversion_daily (company_id, action_id);
create index conversion_daily_campaign_idx on public.conversion_daily (campaign_id) where campaign_id is not null;

alter table public.conversion_actions enable row level security;
alter table public.conversion_daily enable row level security;
revoke all on public.conversion_actions, public.conversion_daily from public, anon, authenticated;
grant select on public.conversion_actions, public.conversion_daily to authenticated;
grant update (label, kind, counts_as_lead, confirmed) on public.conversion_actions to authenticated;
grant select, insert, update, delete on public.conversion_actions, public.conversion_daily to service_role;

create policy conversion_actions_select on public.conversion_actions for select to authenticated
  using ((select private.is_member(company_id)));
create policy conversion_actions_update on public.conversion_actions for update to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])))
  with check ((select private.has_role(company_id, array['owner']::public.app_role[])));
create policy conversion_daily_select on public.conversion_daily for select to authenticated
  using ((select private.is_member(company_id)));

create function public.lead_totals(p_company uuid, p_from date, p_to date)
returns table (source text, kind text, label text, campaign_id uuid, campaign text, leads numeric)
language sql stable security invoker set search_path = ''
as $$
  select a.source, a.kind, a.label, d.campaign_id, c.name, sum(d.conversions)
  from public.conversion_daily d
  join public.conversion_actions a on a.id = d.action_id
  left join public.ad_campaigns c on c.id = d.campaign_id
  where d.company_id = p_company and d.stat_date between p_from and p_to and a.counts_as_lead
  group by a.source, a.kind, a.label, d.campaign_id, c.name
$$;

create function public.lead_trend(p_company uuid, p_from date, p_to date)
returns table (stat_date date, source text, leads numeric)
language sql stable security invoker set search_path = ''
as $$
  select d.stat_date, a.source, sum(d.conversions)
  from public.conversion_daily d
  join public.conversion_actions a on a.id = d.action_id
  where d.company_id = p_company and d.stat_date between p_from and p_to and a.counts_as_lead
  group by d.stat_date, a.source
$$;
revoke execute on function public.lead_totals(uuid, date, date), public.lead_trend(uuid, date, date) from public, anon;
grant execute on function public.lead_totals(uuid, date, date), public.lead_trend(uuid, date, date) to authenticated, service_role;

-- Website form: one secret per company. Only its hash is stored, and only the server can read it.
alter table public.contact_pii
  add column message text check (char_length(message) <= 2000),
  add column click_id text check (char_length(click_id) <= 300);

create table public.lead_intake (
  company_id uuid primary key references public.companies (id) on delete cascade,
  key_hash text not null unique check (char_length(key_hash) = 64),
  created_at timestamptz not null default now(),
  last_lead_at timestamptz,
  minute_start timestamptz not null default now(),
  minute_count integer not null default 0,
  day_start date not null default current_date,
  day_count integer not null default 0
);
alter table public.lead_intake enable row level security;
revoke all on public.lead_intake from public, anon, authenticated;
grant select, insert, update, delete on public.lead_intake to service_role;
-- The Owner may see that a key exists and when it was last used, never the hash.
grant select (company_id, created_at, last_lead_at) on public.lead_intake to authenticated;
create policy lead_intake_select on public.lead_intake for select to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])));

-- One transaction: check the key, count it against the limit, then create the contact or add to the existing one.
create function public.intake_lead(p_key_hash text, p_name text, p_email text, p_phone text, p_message text, p_source text, p_click_id text, p_note text)
returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  i public.lead_intake;
  v_contact uuid;
  v_digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
begin
  select * into i from public.lead_intake where key_hash = p_key_hash for update;
  if not found then return 'unknown_key'; end if;
  if i.minute_start < now() - interval '1 minute' then i.minute_start := now(); i.minute_count := 0; end if;
  if i.day_start <> current_date then i.day_start := current_date; i.day_count := 0; end if;
  if i.minute_count >= 10 or i.day_count >= 200 then return 'rate_limited'; end if;
  update public.lead_intake set minute_start = i.minute_start, minute_count = i.minute_count + 1,
    day_start = i.day_start, day_count = i.day_count + 1, last_lead_at = now()
    where company_id = i.company_id;

  if p_email is not null then
    select contact_id into v_contact from public.contact_pii where company_id = i.company_id and email = p_email;
  end if;
  if v_contact is null and char_length(v_digits) = 10 then
    select contact_id into v_contact from public.contact_pii
      where company_id = i.company_id and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = v_digits
      limit 1;
  end if;

  if v_contact is null then
    insert into public.contacts (company_id, source, stage, last_activity_at) values (i.company_id, p_source, 'lead', now()) returning id into v_contact;
    insert into public.contact_pii (contact_id, company_id, full_name, email, phone, message, click_id)
      values (v_contact, i.company_id, p_name, p_email, p_phone, p_message, p_click_id);
  else
    -- Never overwrite a known name, email or phone with what a form says.
    update public.contact_pii set email = coalesce(email, p_email), phone = coalesce(phone, p_phone),
      message = coalesce(p_message, message), click_id = coalesce(p_click_id, click_id) where contact_id = v_contact;
    update public.contacts set last_activity_at = now() where id = v_contact;
  end if;
  insert into public.contact_events (company_id, contact_id, event_type, note) values (i.company_id, v_contact, 'inquiry', p_note);
  insert into public.alerts (company_id, dedupe_key, severity, title, body)
    values (i.company_id, 'lead:' || gen_random_uuid(), 'info', 'New website lead', 'Someone filled in your website form. Open Customers to reply. Source: ' || p_source || '.');
  return 'ok';
end;
$$;
revoke execute on function public.intake_lead(text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.intake_lead(text, text, text, text, text, text, text, text) to service_role;
