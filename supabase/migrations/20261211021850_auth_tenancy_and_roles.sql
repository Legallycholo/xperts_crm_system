-- Xperts CRM: companies, profiles, role-based memberships, invitations, audit log.
-- Roles: owner (everything), marketer (edit budgets, approve AI), viewer (read-only).

create schema if not exists private;
grant usage on schema private to authenticated;

create type public.app_role as enum ('owner', 'marketer', 'viewer');

-- ---------------------------------------------------------------- tables

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  currency char(3) not null default 'USD',
  timezone text not null default 'UTC',
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  created_at timestamptz not null default now()
);

create table public.memberships (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index memberships_user_id_idx on public.memberships (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email text not null check (email = lower(email) and position('@' in email) > 1),
  role public.app_role not null,
  invited_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz
);
create unique index invitations_open_email_idx on public.invitations (company_id, email) where accepted_at is null;
create index invitations_open_lookup_idx on public.invitations (email) where accepted_at is null;

create table public.audit_log (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) <= 80),
  entity text not null check (char_length(entity) <= 80),
  entity_id text,
  details jsonb not null default '{}'::jsonb check (pg_column_size(details) <= 8192),
  created_at timestamptz not null default now()
);
create index audit_log_company_created_idx on public.audit_log (company_id, created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id);

alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_log enable row level security;

-- ------------------------------------------------- private helper functions
-- SECURITY DEFINER so policies can read memberships without recursing into its
-- own RLS. They live in the unexposed "private" schema and always key off auth.uid().

create function private.is_member(p_company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.company_id = p_company and m.user_id = (select auth.uid())
  );
$$;

create function private.has_role(p_company uuid, p_roles public.app_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.company_id = p_company and m.user_id = (select auth.uid()) and m.role = any (p_roles)
  );
$$;

create function private.shares_company_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.memberships a
    join public.memberships b on b.company_id = a.company_id
    where a.user_id = (select auth.uid()) and b.user_id = p_user
  );
$$;

revoke execute on function private.is_member(uuid), private.has_role(uuid, public.app_role[]), private.shares_company_with(uuid) from public, anon;
grant execute on function private.is_member(uuid), private.has_role(uuid, public.app_role[]), private.shares_company_with(uuid) to authenticated;

-- ------------------------------------------------------------ trigger logic

-- The creator of a company becomes its first owner.
create function private.add_company_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is not null then
    insert into public.memberships (company_id, user_id, role) values (new.id, new.created_by, 'owner');
  end if;
  return new;
end;
$$;
create trigger companies_add_owner after insert on public.companies
  for each row execute function private.add_company_owner();

-- A company can never be left without an owner.
create function private.guard_last_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from public.companies c where c.id = old.company_id)
     and not exists (
       select 1 from public.memberships m
       where m.company_id = old.company_id and m.role = 'owner' and m.user_id <> old.user_id
     ) then
    raise exception 'A company must keep at least one owner' using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
create trigger memberships_guard_last_owner before update of role or delete on public.memberships
  for each row execute function private.guard_last_owner();

-- Membership changes are written to the audit log.
create function private.audit_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
    values (new.company_id, (select auth.uid()), 'member.added', 'membership', new.user_id::text, jsonb_build_object('role', new.role));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
    values (new.company_id, (select auth.uid()), 'member.role_changed', 'membership', new.user_id::text, jsonb_build_object('from', old.role, 'to', new.role));
    return new;
  else
    if exists (select 1 from public.companies c where c.id = old.company_id) then
      insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
      values (old.company_id, (select auth.uid()), 'member.removed', 'membership', old.user_id::text, jsonb_build_object('role', old.role));
    end if;
    return old;
  end if;
end;
$$;
create trigger memberships_audit after insert or update of role or delete on public.memberships
  for each row execute function private.audit_membership();

-- Accepting an invitation requires a CONFIRMED email, so nobody can claim an
-- invite by signing up with someone else's address.
create function private.accept_invitations(p_user uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  with accepted as (
    update public.invitations i
       set accepted_at = now()
     where i.email = lower(p_email) and i.accepted_at is null and i.expires_at > now()
    returning i.company_id, i.role
  )
  insert into public.memberships (company_id, user_id, role)
  select company_id, p_user, role from accepted
  on conflict (company_id, user_id) do nothing;
end;
$$;

create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(new.raw_user_meta_data ->> 'full_name', 120), ''));
  if new.email is not null and new.email_confirmed_at is not null then
    perform private.accept_invitations(new.id, new.email);
  end if;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.handle_user_confirmed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null then
    perform private.accept_invitations(new.id, new.email);
  end if;
  return new;
end;
$$;
create trigger on_auth_user_confirmed after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.handle_user_confirmed();

-- ------------------------------------------------------------------ grants
-- Nothing for anon. Signed-in users get only the columns they may touch.

revoke all on public.companies, public.profiles, public.memberships, public.invitations, public.audit_log from public, anon, authenticated;

grant select on public.companies to authenticated;
grant insert (id, name, currency, timezone, created_by) on public.companies to authenticated;
grant update (name, currency, timezone) on public.companies to authenticated;

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

grant select, delete on public.memberships to authenticated;
grant update (role) on public.memberships to authenticated;

grant select, delete on public.invitations to authenticated;
grant insert (company_id, email, role, invited_by) on public.invitations to authenticated;

grant select on public.audit_log to authenticated;
grant insert (company_id, actor_id, action, entity, entity_id, details) on public.audit_log to authenticated;

-- ---------------------------------------------------------------- policies

create policy companies_select on public.companies for select to authenticated
  using ((select private.is_member(id)));
create policy companies_insert on public.companies for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );
create policy companies_update on public.companies for update to authenticated
  using ((select private.has_role(id, array['owner']::public.app_role[])))
  with check ((select private.has_role(id, array['owner']::public.app_role[])));

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.shares_company_with(id)));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy memberships_select on public.memberships for select to authenticated
  using ((select private.is_member(company_id)));
create policy memberships_update on public.memberships for update to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])))
  with check ((select private.has_role(company_id, array['owner']::public.app_role[])));
create policy memberships_delete on public.memberships for delete to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.has_role(company_id, array['owner']::public.app_role[]))
  );

create policy invitations_select on public.invitations for select to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])));
create policy invitations_insert on public.invitations for insert to authenticated
  with check (
    invited_by = (select auth.uid())
    and (select private.has_role(company_id, array['owner']::public.app_role[]))
  );
create policy invitations_delete on public.invitations for delete to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])));

create policy audit_log_select on public.audit_log for select to authenticated
  using ((select private.has_role(company_id, array['owner']::public.app_role[])));
create policy audit_log_insert on public.audit_log for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and (select private.is_member(company_id))
  );
