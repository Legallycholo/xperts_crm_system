-- Access requests: a person with a company's join code asks to join; an Owner approves or rejects.
-- The join code sits in its own owner-only table so Marketers and Viewers cannot read it.

create table public.company_join_settings (
  company_id uuid primary key references public.companies (id) on delete cascade,
  join_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  accepts_requests boolean not null default false
);
alter table public.company_join_settings enable row level security;
revoke all on public.company_join_settings from public, anon, authenticated;
grant select on public.company_join_settings to authenticated;
grant update (accepts_requests) on public.company_join_settings to authenticated;
create policy join_settings_select on public.company_join_settings for select to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])));
create policy join_settings_update on public.company_join_settings for update to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])))
  with check ((select private.has_role(company_id, array['owner']::public.app_role[])));

create function private.add_join_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.company_join_settings (company_id) values (new.id);
  return new;
end;
$$;
create trigger companies_add_join_settings after insert on public.companies
  for each row execute function private.add_join_settings();
insert into public.company_join_settings (company_id) select id from public.companies on conflict do nothing;

create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  message text check (message is null or char_length(message) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index access_requests_one_pending_idx on public.access_requests (company_id, user_id) where status = 'pending';
create index access_requests_company_status_idx on public.access_requests (company_id, status);
create index access_requests_user_idx on public.access_requests (user_id);
create index access_requests_decided_by_idx on public.access_requests (decided_by);

alter table public.access_requests enable row level security;
revoke all on public.access_requests from public, anon, authenticated;
grant select on public.access_requests to authenticated; -- writes go only through the functions below
create policy access_requests_select on public.access_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role(company_id, array['owner']::public.app_role[])));

-- Attempt log so join-code guessing can be rate limited.
create table private.access_attempts (user_id uuid not null, at timestamptz not null default now());
create index access_attempts_user_at_idx on private.access_attempts (user_id, at desc);
alter table private.access_attempts enable row level security;

create function private.request_access(p_code text, p_message text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mail text := (select private.my_confirmed_email());
  cid uuid;
begin
  if me is null or mail is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.memberships where user_id = me) then raise exception 'already_member' using errcode = 'P0001'; end if;

  delete from private.access_attempts where at < now() - interval '1 day';
  if (select count(*) from private.access_attempts where user_id = me and at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many_attempts' using errcode = '54000';
  end if;
  insert into private.access_attempts (user_id) values (me);

  select company_id into cid from public.company_join_settings where join_code = lower(trim(p_code)) and accepts_requests;
  if cid is not null then
    insert into public.access_requests (company_id, user_id, email, full_name, message)
    select cid, me, mail, p.full_name, nullif(left(p_message, 500), '')
      from public.profiles p where p.id = me
    on conflict (company_id, user_id) where status = 'pending' do nothing;
  end if;
  return 'sent'; -- identical answer for a wrong code, so codes cannot be probed
end;
$$;

create function private.withdraw_access_request()
returns void language sql security definer set search_path = '' as $$
  update public.access_requests set status = 'withdrawn', decided_at = now()
   where user_id = (select auth.uid()) and status = 'pending'
$$;

create function private.decide_access_request(p_request uuid, p_approve boolean, p_role public.app_role default 'viewer')
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r public.access_requests;
begin
  select * into r from public.access_requests where id = p_request and status = 'pending' for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if me is null or not (select private.has_role(r.company_id, array['owner']::public.app_role[])) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_approve then
    if exists (select 1 from public.memberships where user_id = r.user_id) then
      raise exception 'already_member' using errcode = 'P0001';
    end if;
    insert into public.memberships (company_id, user_id, role) values (r.company_id, r.user_id, p_role)
      on conflict (company_id, user_id) do nothing;
  end if;
  update public.access_requests
     set status = case when p_approve then 'approved' else 'rejected' end, decided_by = me, decided_at = now()
   where id = r.id;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (r.company_id, me, case when p_approve then 'access_request.approved' else 'access_request.rejected' end,
          'access_request', r.id::text, jsonb_build_object('email', r.email, 'role', p_role));
  return case when p_approve then 'approved' else 'rejected' end;
end;
$$;

create function private.regenerate_join_code(p_company uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare fresh text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if not (select private.has_role(p_company, array['owner']::public.app_role[])) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.company_join_settings set join_code = fresh where company_id = p_company;
  return fresh;
end;
$$;

-- The company a person is waiting on (the requester cannot read the companies table yet).
create function private.my_pending_request()
returns table (id uuid, company_name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, c.name, r.created_at
    from public.access_requests r join public.companies c on c.id = r.company_id
   where r.user_id = (select auth.uid()) and r.status = 'pending'
$$;

revoke execute on function private.add_join_settings(), private.request_access(text, text), private.withdraw_access_request(),
  private.decide_access_request(uuid, boolean, public.app_role), private.regenerate_join_code(uuid), private.my_pending_request() from public, anon;
grant execute on function private.request_access(text, text), private.withdraw_access_request(),
  private.decide_access_request(uuid, boolean, public.app_role), private.regenerate_join_code(uuid), private.my_pending_request() to authenticated;

create function public.request_access(p_code text, p_message text default null)
returns text language sql security invoker set search_path = '' as $$ select private.request_access(p_code, p_message) $$;
create function public.withdraw_access_request()
returns void language sql security invoker set search_path = '' as $$ select private.withdraw_access_request() $$;
create function public.decide_access_request(p_request uuid, p_approve boolean, p_role public.app_role default 'viewer')
returns text language sql security invoker set search_path = '' as $$ select private.decide_access_request(p_request, p_approve, p_role) $$;
create function public.regenerate_join_code(p_company uuid)
returns text language sql security invoker set search_path = '' as $$ select private.regenerate_join_code(p_company) $$;
create function public.my_pending_request()
returns table (id uuid, company_name text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.my_pending_request() $$;

revoke execute on function public.request_access(text, text), public.withdraw_access_request(),
  public.decide_access_request(uuid, boolean, public.app_role), public.regenerate_join_code(uuid), public.my_pending_request() from public, anon;
grant execute on function public.request_access(text, text), public.withdraw_access_request(),
  public.decide_access_request(uuid, boolean, public.app_role), public.regenerate_join_code(uuid), public.my_pending_request() to authenticated;
