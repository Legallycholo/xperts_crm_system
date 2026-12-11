-- Teammates need to see each other's email in the team list, and inviting someone
-- who already has a confirmed account should add them straight away.

alter table public.profiles add column email text;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, nullif(left(new.raw_user_meta_data ->> 'full_name', 120), ''), new.email);
  if new.email is not null and new.email_confirmed_at is not null then
    perform private.accept_invitations(new.id, new.email);
  end if;
  return new;
end;
$$;

create function private.sync_profile_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_profile_email();

create function private.invitation_auto_accept()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  existing uuid;
begin
  select u.id into existing
    from auth.users u
   where u.email = new.email and u.email_confirmed_at is not null
   limit 1;
  if existing is not null then
    perform private.accept_invitations(existing, new.email);
  end if;
  return null;
end;
$$;
create trigger invitations_auto_accept after insert on public.invitations
  for each row execute function private.invitation_auto_accept();
