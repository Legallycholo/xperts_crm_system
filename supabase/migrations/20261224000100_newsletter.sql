-- Newsletter: website sign-ups that must confirm their email, and the issues written and sent from the CRM.
-- The list lives here. Resend holds a copy of the confirmed people, sends the emails and honours unsubscribes.

create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) between 3 and 320),
  status text not null default 'pending' check (status in ('pending', 'subscribed', 'unsubscribed', 'bounced', 'complained')),
  source text not null default 'website' check (char_length(source) between 1 and 200),
  -- Only a hash of the link in the confirmation email. No expiry means the link was used.
  token_hash text unique check (char_length(token_hash) = 64),
  token_expires_at timestamptz,
  confirm_sent_at timestamptz,
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  -- Null while a confirmed person still has to be copied to Resend.
  resend_contact_id text,
  created_at timestamptz not null default now(),
  unique (company_id, email)
);
create index newsletter_subscribers_list_idx on public.newsletter_subscribers (company_id, status, created_at desc);

create table public.newsletter_issues (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 200),
  preview text not null default '' check (char_length(preview) <= 200),
  body text not null default '' check (char_length(body) <= 50000),
  status text not null default 'draft' check (status in ('draft', 'sending', 'sent')),
  broadcast_id text,
  recipients integer not null default 0,
  delivered integer not null default 0,
  bounced integer not null default 0,
  complained integer not null default 0,
  unsubscribed integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz
);
create index newsletter_issues_list_idx on public.newsletter_issues (company_id, created_at desc);
create index newsletter_issues_created_by_idx on public.newsletter_issues (created_by);

create table public.newsletter_settings (
  company_id uuid primary key references public.companies (id) on delete cascade,
  segment_id text,
  minute_start timestamptz not null default now(),
  minute_count integer not null default 0,
  day_start date not null default current_date,
  day_count integer not null default 0
);

alter table public.newsletter_subscribers enable row level security;
alter table public.newsletter_issues enable row level security;
alter table public.newsletter_settings enable row level security;
revoke all on public.newsletter_subscribers, public.newsletter_issues, public.newsletter_settings from public, anon, authenticated;
grant select, insert, update, delete on public.newsletter_subscribers, public.newsletter_issues, public.newsletter_settings to service_role;

-- Subscribers are personal details: Owner and Marketer only, and never the token hash. Only the server writes them.
grant select (id, company_id, email, status, source, confirm_sent_at, confirmed_at, unsubscribed_at, created_at) on public.newsletter_subscribers to authenticated;
create policy newsletter_subscribers_select on public.newsletter_subscribers for select to authenticated
  using ((select private.has_role(company_id, array['owner', 'marketer']::public.app_role[])));

-- Everyone in the company can read issues. Owner and Marketer write drafts; only the server can mark one as sent.
grant select, delete on public.newsletter_issues to authenticated;
grant insert (id, company_id, subject, preview, body, created_by) on public.newsletter_issues to authenticated;
grant update (subject, preview, body, updated_at) on public.newsletter_issues to authenticated;
create policy newsletter_issues_select on public.newsletter_issues for select to authenticated
  using ((select private.is_member(company_id)));
create policy newsletter_issues_insert on public.newsletter_issues for insert to authenticated
  with check (status = 'draft' and (select private.has_role(company_id, array['owner', 'marketer']::public.app_role[])));
create policy newsletter_issues_update on public.newsletter_issues for update to authenticated
  using (status = 'draft' and (select private.has_role(company_id, array['owner', 'marketer']::public.app_role[])))
  with check (status = 'draft' and (select private.has_role(company_id, array['owner', 'marketer']::public.app_role[])));
create policy newsletter_issues_delete on public.newsletter_issues for delete to authenticated
  using (status = 'draft' and (select private.has_role(company_id, array['owner', 'marketer']::public.app_role[])));

-- newsletter_settings: no policies on purpose. Only the server reads it.
comment on table public.newsletter_settings is 'Deny-all by design: RLS on, no policies, no grants. Only the server-side secret key uses it.';

create trigger newsletter_issues_audit after insert or update or delete on public.newsletter_issues
  for each row execute function private.audit_row();

-- How many people are on the list, for every role. Counts only, so a Viewer learns no addresses.
create function public.newsletter_counts(p_company uuid)
returns table (status text, people bigint)
language sql stable security definer set search_path = ''
as $$
  select s.status, count(*) from public.newsletter_subscribers s
  where s.company_id = p_company and (select private.is_member(p_company))
  group by s.status;
$$;
revoke execute on function public.newsletter_counts(uuid) from public, anon;
grant execute on function public.newsletter_counts(uuid) to authenticated;

-- A website sign-up. Uses the website's lead key, with its own limits, so sign-up spam can never block real leads.
-- Answers: unknown_key, rate_limited, wait (emailed a moment ago), already (on the list), send (email the new link).
create function public.newsletter_subscribe(p_key_hash text, p_email text, p_source text, p_token_hash text)
returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  v_company uuid;
  s public.newsletter_settings;
  sub public.newsletter_subscribers;
begin
  select company_id into v_company from public.lead_intake where key_hash = p_key_hash;
  if not found then return 'unknown_key'; end if;

  -- Locking this row makes sign-ups take turns, so two at once cannot both slip under a limit.
  insert into public.newsletter_settings (company_id) values (v_company) on conflict (company_id) do nothing;
  select * into s from public.newsletter_settings where company_id = v_company for update;
  select * into sub from public.newsletter_subscribers where company_id = v_company and email = p_email;

  if sub.confirm_sent_at > now() - interval '10 minutes' then return 'wait'; end if;

  if s.minute_start < now() - interval '1 minute' then s.minute_start := now(); s.minute_count := 0; end if;
  if s.day_start <> current_date then s.day_start := current_date; s.day_count := 0; end if;
  if s.minute_count >= 5 or s.day_count >= 50 then return 'rate_limited'; end if;
  update public.newsletter_settings set minute_start = s.minute_start, minute_count = s.minute_count + 1,
    day_start = s.day_start, day_count = s.day_count + 1 where company_id = v_company;

  if sub.status = 'subscribed' then
    update public.newsletter_subscribers set confirm_sent_at = now() where id = sub.id;
    return 'already';
  end if;

  -- Someone who left keeps that status until they confirm again.
  insert into public.newsletter_subscribers (company_id, email, source, token_hash, token_expires_at, confirm_sent_at)
    values (v_company, p_email, p_source, p_token_hash, now() + interval '7 days', now())
  on conflict (company_id, email) do update
    set token_hash = excluded.token_hash, token_expires_at = excluded.token_expires_at, confirm_sent_at = excluded.confirm_sent_at;
  return 'send';
end;
$$;

-- The button behind the link in the email. Answers: unknown_key, invalid, expired, already, confirmed.
create function public.newsletter_confirm(p_key_hash text, p_token_hash text)
returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  v_company uuid;
  sub public.newsletter_subscribers;
begin
  select company_id into v_company from public.lead_intake where key_hash = p_key_hash;
  if not found then return 'unknown_key'; end if;
  select * into sub from public.newsletter_subscribers where company_id = v_company and token_hash = p_token_hash for update;
  if not found then return 'invalid'; end if;
  if sub.token_expires_at is null then
    -- A used link never puts someone back on the list after they left.
    return case when sub.status = 'subscribed' then 'already' else 'invalid' end;
  end if;
  if sub.token_expires_at < now() then return 'expired'; end if;
  update public.newsletter_subscribers
    set status = 'subscribed', confirmed_at = now(), unsubscribed_at = null, token_expires_at = null, resend_contact_id = null
    where id = sub.id;
  return 'confirmed';
end;
$$;

revoke execute on function public.newsletter_subscribe(text, text, text, text) from public, anon, authenticated;
revoke execute on function public.newsletter_confirm(text, text) from public, anon, authenticated;
grant execute on function public.newsletter_subscribe(text, text, text, text) to service_role;
grant execute on function public.newsletter_confirm(text, text) to service_role;
