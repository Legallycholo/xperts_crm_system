-- Invitations become a request the invitee answers (accept or decline) instead of auto-accepting.
-- Logic lives in the unexposed "private" schema; thin SECURITY INVOKER wrappers in "public" are the API.

alter table public.invitations
  add column status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked')),
  add column responded_at timestamptz;

update public.invitations set status = 'accepted', responded_at = accepted_at where accepted_at is not null;

drop index if exists public.invitations_open_email_idx;
drop index if exists public.invitations_open_lookup_idx;
create unique index invitations_pending_email_idx on public.invitations (company_id, email) where status = 'pending';
create index invitations_pending_lookup_idx on public.invitations (email) where status = 'pending';

-- No more automatic acceptance: the person must answer.
drop trigger if exists invitations_auto_accept on public.invitations;
drop trigger if exists on_auth_user_confirmed on auth.users;
drop function if exists private.invitation_auto_accept();
drop function if exists private.handle_user_confirmed();
drop function if exists private.accept_invitations(uuid, text);

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, nullif(left(new.raw_user_meta_data ->> 'full_name', 120), ''), new.email);
  return new;
end;
$$;

-- The signed-in user's CONFIRMED email, read from auth.users (never from a user-editable claim).
create function private.my_confirmed_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
   where u.id = (select auth.uid()) and u.email_confirmed_at is not null
$$;
revoke execute on function private.my_confirmed_email() from public, anon;
grant execute on function private.my_confirmed_email() to authenticated;

create function private.my_pending_invitations()
returns table (id uuid, company_name text, role public.app_role, invited_by_name text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, c.name, i.role, coalesce(p.full_name, p.email), i.expires_at
    from public.invitations i
    join public.companies c on c.id = i.company_id
    left join public.profiles p on p.id = i.invited_by
   where i.status = 'pending' and i.expires_at > now()
     and i.email = (select private.my_confirmed_email())
   order by i.created_at
$$;

create function private.respond_to_invitation(p_invitation uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mail text := (select private.my_confirmed_email());
  inv public.invitations;
begin
  if me is null or mail is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into inv from public.invitations
   where id = p_invitation and status = 'pending' and expires_at > now() and email = mail
   for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_accept then
    -- One company per person for now.
    if exists (select 1 from public.memberships where user_id = me) then
      raise exception 'already_member' using errcode = 'P0001';
    end if;
    insert into public.memberships (company_id, user_id, role) values (inv.company_id, me, inv.role)
      on conflict (company_id, user_id) do nothing;
    update public.invitations set status = 'accepted', accepted_at = now(), responded_at = now() where id = inv.id;
    return 'accepted';
  end if;
  update public.invitations set status = 'declined', responded_at = now() where id = inv.id;
  return 'declined';
end;
$$;

-- Audit every status change.
create function private.audit_invitation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status is distinct from new.status then
    insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
    values (new.company_id, (select auth.uid()), 'invitation.' || new.status, 'invitation', new.id::text,
            jsonb_build_object('email', new.email, 'role', new.role));
  end if;
  return new;
end;
$$;
create trigger invitations_audit after update of status on public.invitations
  for each row execute function private.audit_invitation();

revoke execute on function private.my_pending_invitations(), private.respond_to_invitation(uuid, boolean), private.audit_invitation() from public, anon;
grant execute on function private.my_pending_invitations(), private.respond_to_invitation(uuid, boolean) to authenticated;

-- Owners cancel an invitation by marking it revoked (history is kept) instead of deleting it.
grant update (status, responded_at) on public.invitations to authenticated;
create policy invitations_revoke on public.invitations for update to authenticated
  using (status = 'pending' and (select private.has_role(company_id, array['owner']::public.app_role[])))
  with check (status = 'revoked' and (select private.has_role(company_id, array['owner']::public.app_role[])));

-- Public API: SECURITY INVOKER wrappers, so the signed-in user's rights apply and the advisor stays quiet.
create function public.my_pending_invitations()
returns table (id uuid, company_name text, role public.app_role, invited_by_name text, expires_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from private.my_pending_invitations()
$$;
create function public.respond_to_invitation(p_invitation uuid, p_accept boolean)
returns text language sql security invoker set search_path = '' as $$
  select private.respond_to_invitation(p_invitation, p_accept)
$$;
revoke execute on function public.my_pending_invitations(), public.respond_to_invitation(uuid, boolean) from public, anon;
grant execute on function public.my_pending_invitations(), public.respond_to_invitation(uuid, boolean) to authenticated;
