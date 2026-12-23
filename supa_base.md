# supa_base.md: Plan for fully working sign-up, login and accept / reject

Status (2026-12-11): **all AI steps are implemented and tested.** What is left is the manual steps (section 5) and CAPTCHA wiring (D2), which needs your site key. See "Implementation status" at the end of this file. The code blocks in sections 6 and 7 are the original plan; where the real code differs, the status section says how.

Live app: `https://xpertscrmsystem.vercel.app`
Supabase project ref: `iosojcoyozrcqxqypttc`
Vercel project: `xperts_crm_system`

**Changed 2026-12-23: one company only.** Nobody can create a company any more. Parts of this file that say a new user creates one no longer apply: they accept an invitation, or use a join code and wait for an Owner.

## 1. What "solicitations" means here

Two kinds of request can reach a company. The plan covers both.

| Kind | Who starts it | Who decides | Today |
|------|---------------|-------------|-------|
| **Invitation** | An Owner invites an email address with a role | The invited person accepts or declines | The invite is accepted **automatically** the moment that email has a confirmed account. Nobody can decline. |
| **Access request** | A new person asks to join a company (using a join code) | The Owner approves or rejects, and picks the role | **Does not exist.** A person with no company can only create a brand-new company. |

## 2. Where things stand

Verified on the live Supabase project with throwaway users (since deleted):

- Email + password sign-in, wrong-password message, signed-out redirect to `/login`.
- New user without a company goes to onboarding, creates a company and becomes Owner.
- Owner can invite, change roles, remove members. Roles are enforced by the database (row-level security).
- Short passwords are rejected on the sign-up form.

Not verified, or missing:

| Gap | Why it matters |
|-----|----------------|
| Real sign-up with a real confirmation email | Never tested. My test users were inserted into the database with confirmed emails. |
| Supabase Site URL and Redirect URLs | Cannot be read or changed from here. If wrong, the confirmation link points at the wrong address. |
| Custom email sender (SMTP) | Supabase's built-in sender allows only a few emails an hour and often lands in spam. |
| Forgot password and reset password | Not built. A user who forgets a password is locked out. |
| Resend confirmation email | Not built. |
| Invitee accepts or declines | Not built (auto-accept today). |
| Access requests (ask to join, Owner approves or rejects) | Not built. |
| Invitation emails | Not sent. The Owner must tell the person to sign up. |
| Sign-up with an already-registered email | Supabase hides this on purpose and shows the same success message. The UI should say "if this email is new we sent a link". |
| One company per user | The app uses the user's first membership. Fine for now, noted as a limit. |

## 3. Decisions needed from you

Claude proceeds with the **recommended** choice unless you say otherwise.

| # | Question | Recommended | Alternative |
|---|----------|-------------|-------------|
| D1 | How does a stranger find a company to ask to join? | A **join code** the Owner shares, with an on/off switch (off by default) | No access requests, invitations only |
| D2 | Must an invited person explicitly accept? | **Yes**, with Accept and Decline buttons | Keep auto-accept |
| D3 | Who can approve access requests and pick the role? | **Owner only** | Owner and Marketer |
| D4 | Which email provider for sending? | **Resend** (simple, free tier, Supabase supports SMTP) | Postmark, SendGrid, Amazon SES, Google Workspace SMTP |
| D5 | Sender address | `no-reply@<your domain>` (needs DNS records, step M6) | A free-tier shared sender (more likely to hit spam) |
| D6 | Google sign-in ("Continue with Google") | **Later**, not in this plan | Add now |
| D7 | Many companies per user | **No**, one company per user for now | Add a company switcher later |

## 4. Aligned step list (who does what)

"You" means a manual step only you can do (dashboard, DNS, accounts, mailbox). "Claude" means code and database work Claude can do once approved.

### Phase A: Make the existing sign-up and login work on the live site

| Step | Who | What | Done when |
|------|-----|------|-----------|
| A1 | You | Set Site URL and Redirect URLs in Supabase (M1) | Confirmation link opens the live app |
| A2 | You | Check Email provider settings: Confirm email ON, minimum password length (M2) | Settings match this plan |
| A3 | You | Connect a custom SMTP sender (M3 to M6) | Test email arrives in a real inbox, not spam |
| A4 | Claude | Show a clear message on `/login` when the confirmation link fails or expired, plus **Resend confirmation email** (code in section 6.1) | Failed link shows a helpful message and a resend button |
| A5 | Claude | Add **Forgot password** and **Reset password** pages (section 6.2) | A user can reset their password from the login page |
| A6 | You | Real sign-up test with a real inbox (M7) | You can sign up, confirm, sign in and land on onboarding |

### Phase B: Invitations that can be accepted or declined (D2)

| Step | Who | What | Done when |
|------|-----|------|-----------|
| B1 | Claude | Migration: add `status` to invitations, remove auto-accept, add `respond_to_invitation` (section 7.1) | Pending invites stay pending until the person answers |
| B2 | Claude | Onboarding and Home banner: "You have N invitations" with Accept and Decline (section 6.3) | Invitee sees and answers invitations |
| B3 | Claude | Settings shows invitation status (Pending, Accepted, Declined) to the Owner | Owner sees the outcome |
| B4 | Claude | Run the database tests in section 8.1 against the live project, then clean up | All pass, test data deleted |
| B5 | You | (Optional, needs A3) Turn on invitation emails by choosing the template text (M8) | Invitee gets an email with a link |
| B6 | Claude | (Needs B5) Send the invitation email (section 6.4) | Invitee receives the email |

### Phase C: Access requests that an Owner can approve or reject (D1, D3)

| Step | Who | What | Done when |
|------|-----|------|-----------|
| C1 | Claude | Migration: `join_code`, `accepts_requests`, `access_requests`, `request_access`, `decide_access_request` (section 7.2) | Tables and functions exist, advisors checked |
| C2 | Claude | Onboarding gets three options: create a company, enter a join code, see invitations (section 6.5) | A new user can ask to join |
| C3 | Claude | "Waiting for approval" screen for a user with a pending request, with Withdraw | Requester sees status |
| C4 | Claude | Settings: **Access requests** card with Approve (choose role) and Reject, plus join-code on/off and Regenerate (section 6.6) | Owner can decide |
| C5 | Claude | Bell counts pending requests for Owners | Owner is notified in the app |
| C6 | Claude | Run tests in section 8.2 with throwaway users, then delete them | All pass |
| C7 | You | Decide whether to turn the join code on for your real company (it is off by default) | Your choice recorded |

### Phase D: Hardening before real users

| Step | Who | What | Done when |
|------|-----|------|-----------|
| D1 | You | Enable leaked-password protection and bot protection (CAPTCHA) if your plan allows (M9) | Settings on |
| D2 | Claude | Add the CAPTCHA token to sign-up, sign-in and reset forms once you give the **site key** (section 6.7) | Forms pass the CAPTCHA check |
| D3 | Claude | Run Supabase security and performance advisors, fix what they report | Only expected notices remain |
| D4 | Claude | End-to-end browser test on the live Vercel URL with throwaway users (section 8.3) and delete them | Passes, zero leftover rows |
| D5 | You | Final real-person test: sign up, request access, be approved, be invited, decline an invite (M10) | Everything works with real inboxes |

Suggested order: A, then B, then C, then D. Phases B and C can start before the SMTP sender exists, but the full experience needs it.

## 5. Manual steps in detail (you)

Supabase dashboard menu names change from time to time. If a label below differs, look for the closest match, and tell Claude what you see.

**M1. Site URL and Redirect URLs**
1. Open Supabase, project `iosojcoyozrcqxqypttc`, Authentication, URL Configuration.
2. Site URL: `https://xpertscrmsystem.vercel.app`
3. Redirect URLs, add each of these:
   - `https://xpertscrmsystem.vercel.app/auth/callback`
   - `http://localhost:3000/auth/callback`
   - `https://*-legallycholo3-6791s-projects.vercel.app/auth/callback` (lets preview deployments work)
4. Save.

**M2. Email sign-in settings**
1. Authentication, Sign In / Providers (or Providers), Email.
2. Keep **Confirm email** turned **on**. Invitations and access requests rely on a confirmed email.
3. Set the minimum password length to at least 8 (the app already requires 8).
4. Keep **Allow new users to sign up** on.
5. Save.

**M3. Pick the email provider (D4)**
Create an account with the provider you chose (Resend is assumed below). Add and verify your sending domain.

**M4. Domain DNS records (D5)**
In your domain's DNS, add the records the provider shows (usually SPF, DKIM and a return-path record). Wait for the provider to show "verified". This can take minutes to a day.

**M5. SMTP credentials**
In the provider, create an SMTP credential or API key for sending. Keep it private. Do not paste it in chat.

**M6. Connect SMTP in Supabase**
1. Authentication, Emails (or Settings), SMTP Settings, turn on **Custom SMTP**.
2. Enter the sender address and name (for example `no-reply@yourdomain.com`, "Xperts CRM"), and the provider's host, port, username and password.
3. Save, then send a test email to yourself.
4. Authentication, Emails, Templates: check the **Confirm sign up** and **Reset password** templates read well. Keep the link variable `{{ .ConfirmationURL }}` in them.
5. Authentication, Rate Limits: confirm the email limit is reasonable (for example 30 per hour) for your team size.

**M7. Real sign-up test (after M1, M2 and M6)**
1. Open the live app in a private browser window.
2. Create an account with a real address you own.
3. Open the email, click the link, and confirm you land in the app (onboarding if you have no company).
4. Sign out and sign in again.
5. Tell Claude what happened, including any error text on screen.

**M8. Invitation email template (only if you want invitation emails)**
Decide the wording (subject and short body). Claude will send it through the provider. If you prefer Supabase to send invitations, say so and Claude will plan around Supabase's invite email instead.

**M9. Protection settings**
1. Authentication, Attack Protection (or Sign In / Providers): turn on **leaked password protection** if available on your plan.
2. Turn on **CAPTCHA**: pick Cloudflare Turnstile or hCaptcha, create a site in that service, paste the **secret key** into Supabase, and give Claude only the **site key** (the public one).

**M10. Final real-person test (after Phases B and C are built)**
Use two real inboxes (A and B):
1. As A (Owner): invite B as Viewer. As B: sign up, see the invitation, **decline** it. Confirm A sees "Declined".
2. As A: invite B again. As B: **accept**. Confirm B is in the company as Viewer.
3. Create a second throwaway account C, enter A's join code, send a request. As A: **reject** it, then have C request again and **approve** it as Marketer.
4. Confirm roles work (a Viewer cannot edit, a Marketer can).

## 6. Code Claude will write (application side, in the plan only)

These are the intended code shapes. They will be adjusted to the exact helpers in the repo when implemented.

### 6.1 Resend confirmation email and clearer callback errors

`src/app/login/actions.ts` (add):

```ts
export async function resendConfirmation(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${await siteOrigin()}/auth/callback` },
  });
  if (error?.code === "over_email_send_rate_limit") return { error: "Too many emails just now. Wait a few minutes." };
  // Same answer whether or not the address exists, so nobody can probe for accounts.
  return { message: "If that address needs confirming, a new link is on its way." };
}
```

`src/app/auth/callback/route.ts` (change): pass the reason along, so the login page can explain it.

```ts
const failure = searchParams.get("error_code") ?? "callback";
return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(failure)}`);
```

`src/app/login/login-form.tsx` (change): when `error` is `otp_expired` or `callback`, show "That link has expired or was already used" with a resend form.

### 6.2 Forgot password and reset password

`src/app/login/actions.ts` (add):

```ts
export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/auth/update-password`,
  });
  return { message: "If that address has an account, a reset link is on its way." };
}

export async function updatePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Use a password with at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords do not match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "Choose a password you have not used before." };
    if (error.code === "weak_password") return { error: "That password is too easy to guess." };
    return { error: "We could not change the password. The link may have expired. Request a new one." };
  }
  redirect("/");
}
```

New pages: `src/app/login/forgot/page.tsx` (email form) and `src/app/auth/update-password/page.tsx` (new password form, requires the session the callback just created). `/auth/*` is already a public prefix in `src/lib/supabase/proxy.ts`, and the update action itself requires the recovery session.

### 6.3 Invitee sees and answers invitations

`src/lib/invitations.ts` (new):

```ts
import { createClient } from "@/lib/supabase/server";

export type MyInvitation = { id: string; company_name: string; role: "owner" | "marketer" | "viewer"; invited_by_name: string | null; expires_at: string };

export async function myPendingInvitations(): Promise<MyInvitation[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_pending_invitations");
  return (data ?? []) as MyInvitation[];
}
```

`src/app/onboarding/actions.ts` (add):

```ts
export async function respondToInvitation(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const id = String(formData.get("id") ?? "");
  const decision = formData.get("decision");
  if (!/^[0-9a-f-]{36}$/i.test(id) || (decision !== "accept" && decision !== "decline")) return { error: "That invitation could not be answered." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("respond_to_invitation", { p_invitation: id, p_accept: decision === "accept" });
  if (error) return { error: "That invitation is no longer available. Ask the Owner to send a new one." };
  if (data === "accepted") redirect("/");
  revalidatePath("/onboarding");
  return { ok: true, message: "Invitation declined." };
}
```

UI: an `InvitationList` client component on `/onboarding`: for each invitation show company name, role, inviter, expiry, and two buttons (Accept, Decline) inside one form with `name="decision"`.

### 6.4 Invitation email (needs the email provider)

`src/lib/email/send.ts` (new). The provider choice (D4) decides the body of this function; with Resend it is one HTTPS call:

```ts
import "server-only";

export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const key = process.env.EMAIL_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false; // Email is optional: the invite still exists without it.
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, text }),
  });
  return res.ok;
}
```

`inviteMember` then calls `sendEmail(email, "You are invited to <company>", "...open <app url> and create an account with this address...")` after the insert, and tells the Owner whether the email was sent. New server-only variables: `EMAIL_API_KEY`, `EMAIL_FROM` (set by you in Vercel).

### 6.5 Onboarding with three choices

`/onboarding` shows, in this order: **Your invitations** (if any), **Ask to join a company** (join code field), **Create a new company**. If the user has a pending access request, `/onboarding` shows the "Waiting for approval" screen with a Withdraw button instead.

`src/app/onboarding/actions.ts` (add):

```ts
export async function requestAccess(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const code = String(formData.get("code") ?? "").trim().slice(0, 32);
  const message = String(formData.get("message") ?? "").trim().slice(0, 500);
  if (!code) return { error: "Enter the join code you were given." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_access", { p_code: code, p_message: message });
  if (error?.code === "54000") return { error: "Too many attempts. Wait an hour and try again." };
  if (error) return { error: "We could not send that request. Please try again." };
  revalidatePath("/onboarding");
  // Same answer for a wrong code, so codes cannot be guessed.
  return { ok: true, message: "If that code is valid, the company Owner has been asked to approve you." };
}

export async function withdrawAccessRequest(): Promise<AuthState> {
  const supabase = await createClient();
  await supabase.rpc("withdraw_access_request");
  revalidatePath("/onboarding");
  return { ok: true };
}
```

### 6.6 Owner decides on access requests

`src/app/(app)/settings/actions.ts` (add):

```ts
export async function decideAccessRequest(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const id = String(formData.get("id") ?? "");
  const approve = formData.get("decision") === "approve";
  const role = parseRole(formData.get("role")) ?? "viewer";
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_access_request", { p_request: id, p_approve: approve, p_role: role });
  if (error) return { error: "That request was already handled or no longer exists." };
  revalidatePath("/settings");
  return { ok: true, message: approve ? `Approved as ${role}.` : "Request rejected." };
}

export async function setJoinCodeEnabled(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.from("companies").update({ accepts_requests: formData.get("enabled") === "on" }).eq("id", session.companyId);
  if (error) return { error: "We could not save that." };
  revalidatePath("/settings");
  return { ok: true };
}

export async function regenerateJoinCode(): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("regenerate_join_code", { p_company: session.companyId });
  if (error) return { error: "We could not regenerate the code." };
  revalidatePath("/settings");
  return { ok: true, message: "New code created. The old one no longer works." };
}
```

Settings page: an **Access requests** card for Owners, listing each pending request (name, email, message, date) with a role dropdown, **Approve** and **Reject** buttons; a join-code row with the code, an on/off switch and **Regenerate**. The bell counts pending requests for Owners (one extra `count` query in `NotificationBell`).

### 6.7 CAPTCHA token (after M9 and your site key)

Add `NEXT_PUBLIC_CAPTCHA_SITE_KEY` (public). Render the provider's widget in the sign-up, sign-in and forgot-password forms, and pass the token:

```ts
await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
await supabase.auth.signUp({ email, password, options: { captchaToken, emailRedirectTo, data: { full_name: fullName } } });
await supabase.auth.resetPasswordForEmail(email, { captchaToken, redirectTo });
```

## 7. Database migrations (applied by Claude after approval)

Each migration is applied to the live project and saved in `supabase/migrations/`. After each one, Claude runs the Supabase security and performance advisors.

### 7.1 `20261213000100_invitation_responses.sql`

```sql
-- 1. Status instead of "accepted_at is null"
alter table public.invitations
  add column status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'revoked')),
  add column responded_at timestamptz;

update public.invitations set status = 'accepted', responded_at = accepted_at where accepted_at is not null;

drop index if exists public.invitations_open_email_idx;
drop index if exists public.invitations_open_lookup_idx;
create unique index invitations_pending_email_idx on public.invitations (company_id, lower(email)) where status = 'pending';
create index invitations_pending_lookup_idx on public.invitations (lower(email)) where status = 'pending';

-- 2. Stop accepting automatically. The person must answer.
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

-- 3. The signed-in user's CONFIRMED email, read from auth.users (not from a token claim)
create function private.my_confirmed_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
   where u.id = (select auth.uid()) and u.email_confirmed_at is not null
$$;
revoke execute on function private.my_confirmed_email() from public, anon;
grant execute on function private.my_confirmed_email() to authenticated;

-- 4. What an invitee may see: only their own pending, unexpired invitations
create function public.my_pending_invitations()
returns table (id uuid, company_name text, role public.app_role, invited_by_name text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, c.name, i.role, p.full_name, i.expires_at
    from public.invitations i
    join public.companies c on c.id = i.company_id
    left join public.profiles p on p.id = i.invited_by
   where i.status = 'pending' and i.expires_at > now()
     and lower(i.email) = (select private.my_confirmed_email())
$$;

-- 5. Accept or decline
create function public.respond_to_invitation(p_invitation uuid, p_accept boolean)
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
   where id = p_invitation and status = 'pending' and expires_at > now() and lower(email) = mail
   for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_accept then
    insert into public.memberships (company_id, user_id, role) values (inv.company_id, me, inv.role)
      on conflict (company_id, user_id) do nothing;
    update public.invitations set status = 'accepted', accepted_at = now(), responded_at = now() where id = inv.id;
    return 'accepted';
  end if;
  update public.invitations set status = 'declined', responded_at = now() where id = inv.id;
  return 'declined';
end;
$$;

-- Owner "cancel invitation" becomes a status change instead of a delete, so history stays.
-- (The existing delete policy keeps working; the app switches to status = 'revoked'.)

-- Audit every status change
create function private.audit_invitation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status is distinct from new.status then
    insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
    values (new.company_id, (select auth.uid()), 'invitation.' || new.status, 'invitation', new.id,
            jsonb_build_object('email', new.email, 'role', new.role));
  end if;
  return new;
end;
$$;
create trigger invitations_audit after update of status on public.invitations
  for each row execute function private.audit_invitation();

-- Grants: callable only by signed-in users
revoke execute on function public.my_pending_invitations(), public.respond_to_invitation(uuid, boolean) from public, anon;
grant execute on function public.my_pending_invitations(), public.respond_to_invitation(uuid, boolean) to authenticated;
```

Note: Supabase's advisor will list `my_pending_invitations` and `respond_to_invitation` as signed-in-callable `SECURITY DEFINER` functions. That is intended: each one checks `auth.uid()` and the confirmed email inside the function. Claude records this as an accepted notice. The alternative, doing the write from the server with the secret key, needs `SUPABASE_SECRET_KEY` and is not recommended here.

### 7.2 `20261213000200_access_requests.sql`

```sql
-- Join code on the company. Only members can read the companies row, so the code stays private.
alter table public.companies
  add column join_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  add column accepts_requests boolean not null default false;

grant update (accepts_requests) on public.companies to authenticated; -- existing owner-only update policy applies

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
grant select on public.access_requests to authenticated; -- writes only through the functions below

create policy access_requests_select on public.access_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role(company_id, array['owner']::public.app_role[])));

-- Small log so join-code guessing can be limited
create table private.access_attempts (user_id uuid not null, at timestamptz not null default now());
create index access_attempts_user_at_idx on private.access_attempts (user_id, at desc);

create function public.request_access(p_code text, p_message text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mail text := (select private.my_confirmed_email());
  cid uuid;
begin
  if me is null or mail is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.memberships where user_id = me) then raise exception 'already_member' using errcode = 'P0001'; end if;

  if (select count(*) from private.access_attempts where user_id = me and at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many_attempts' using errcode = '54000';
  end if;
  insert into private.access_attempts (user_id) values (me);

  select id into cid from public.companies where join_code = lower(trim(p_code)) and accepts_requests;
  if cid is not null then
    insert into public.access_requests (company_id, user_id, email, full_name, message)
    select cid, me, mail, p.full_name, nullif(left(p_message, 500), '')
      from public.profiles p where p.id = me
    on conflict (company_id, user_id) where status = 'pending' do nothing;
  end if;
  return 'sent'; -- identical answer for a wrong code
end;
$$;

create function public.withdraw_access_request()
returns void language sql security definer set search_path = '' as $$
  update public.access_requests set status = 'withdrawn', decided_at = now()
   where user_id = (select auth.uid()) and status = 'pending'
$$;

create function public.decide_access_request(p_request uuid, p_approve boolean, p_role public.app_role default 'viewer')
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
    insert into public.memberships (company_id, user_id, role) values (r.company_id, r.user_id, p_role)
      on conflict (company_id, user_id) do nothing;
  end if;
  update public.access_requests
     set status = case when p_approve then 'approved' else 'rejected' end, decided_by = me, decided_at = now()
   where id = r.id;
  insert into public.audit_log (company_id, actor_id, action, entity, entity_id, details)
  values (r.company_id, me, case when p_approve then 'access_request.approved' else 'access_request.rejected' end,
          'access_request', r.id, jsonb_build_object('email', r.email, 'role', p_role));
  return case when p_approve then 'approved' else 'rejected' end;
end;
$$;

create function public.regenerate_join_code(p_company uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare fresh text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
begin
  if not (select private.has_role(p_company, array['owner']::public.app_role[])) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.companies set join_code = fresh where id = p_company;
  return fresh;
end;
$$;

revoke execute on function public.request_access(text, text), public.withdraw_access_request(),
  public.decide_access_request(uuid, boolean, public.app_role), public.regenerate_join_code(uuid) from public, anon;
grant execute on function public.request_access(text, text), public.withdraw_access_request(),
  public.decide_access_request(uuid, boolean, public.app_role), public.regenerate_join_code(uuid) to authenticated;
```

Also in the TypeScript types (`database.types.ts`): add `access_requests`, the new `invitations` columns, the new `companies` columns, and the function signatures.

## 8. Tests Claude will run (all with throwaway users, deleted afterwards)

### 8.1 Invitations (database level)

Run through `execute_sql` while pretending to be each user (`set local role authenticated` plus `request.jwt.claims`), the same technique used earlier for the Viewer checks.

| Test | Expected |
|------|----------|
| Owner invites B; B has no account yet | Invitation stays `pending` |
| B signs up and confirms | B is **not** added automatically |
| B calls `my_pending_invitations()` | Returns exactly that invitation |
| C (another user) calls `respond_to_invitation` on B's invitation | `P0002 not_found` |
| B with an **unconfirmed** email calls it | `42501` |
| B accepts | Membership with the invited role, status `accepted`, audit row |
| B declines a second invitation | No membership, status `declined`, audit row |
| Owner invites an already-pending address | Unique violation (existing friendly message) |
| Expired invitation | Not listed, cannot be accepted |

### 8.2 Access requests (database level)

| Test | Expected |
|------|----------|
| Join code on, valid code | Pending request row |
| Join code off, or wrong code | Same `sent` answer, **no** row |
| 11th attempt within an hour | `54000` |
| Existing member calls `request_access` | `P0001` |
| Viewer or Marketer calls `decide_access_request` | `42501` |
| Owner approves with role Marketer | Membership created, request `approved`, audit row |
| Owner rejects | No membership, request `rejected` |
| Requester withdraws | Status `withdrawn` |
| Regenerate code | Old code stops working |
| Another company's Owner tries to decide this request | `42501` |

### 8.3 Browser end-to-end (Playwright, desktop 1280 and phone 390)

Sign up form validation, sign in, resend confirmation, forgot and reset password (the reset link step is covered by M7 and M10 with a real inbox, because Claude cannot read your mailbox), invitation accept and decline screens, join-code request, "waiting for approval" screen and Withdraw, Owner approve and reject, bell count, Viewer cannot see the Access requests card. No console errors, no horizontal overflow, axe accessibility check clean. Test users and data are deleted at the end and row counts are confirmed back to zero.

## 9. What Claude cannot do (so it stays in your list)

- Read or change Supabase dashboard settings (URLs, SMTP, rate limits, CAPTCHA, leaked-password protection).
- Create accounts and DNS records with your email provider or CAPTCHA provider.
- Open a real inbox to click confirmation or reset links.
- Decide the policy questions in section 3.

## 10. Order, rollback and risks

- Order: A, then B, then C, then D. Each phase is a separate commit and a separate migration, so any one can be reverted.
- Rollback for the migrations: 7.1 and 7.2 each have a matching `down` script that Claude writes alongside (drop the new functions, tables and columns; restore the old triggers). Applied only if you ask.
- Risk: removing auto-accept changes behaviour for invitations that exist right now. Today's live database has no real invitations (all test data was deleted), so nothing is lost. Any invitation created before the migration is carried over as `pending` or `accepted` by the backfill.
- Risk: access requests let strangers contact your company. The join code is off by default, requests need Owner approval, wrong codes give no hint, and attempts are rate limited.
- Risk: if Site URL or SMTP is wrong, sign-up emails fail even though the code is right. Steps M1 to M7 prove this before anything else is built on it.

## 11. Done means

1. A new person can sign up with a real email, confirm it, and sign in on the live site.
2. A person who forgets their password can reset it.
3. An invited person sees the invitation and can accept or decline, and the Owner sees the outcome.
4. A person with a join code can ask to join, and an Owner can approve (choosing the role) or reject.
5. Viewers and Marketers cannot approve or reject anything, verified at the database level.
6. Security and performance advisors show only expected notices, and all throwaway test data is deleted.

## 12. Implementation status (2026-12-11)

### Done by Claude (live database and code)

| Step | Result |
|------|--------|
| A4 Resend confirmation + clearer failed-link message | Done. `/login` shows a resend form on demand and when a link failed or expired. |
| A5 Forgot and reset password | Done. `/login/forgot`, `/auth/update-password`. Reset link emails need M1 and M6. |
| B1 Invitation accept/decline (migration `20261213000100_invitation_responses.sql`) | Applied. Auto-accept removed. Status `pending / accepted / declined / revoked`. |
| B2 Invitee screen | Done. `/onboarding` lists invitations with Accept and Decline. |
| B3 Owner sees outcomes | Done. Settings shows "Waiting for an answer" and "Recent answers". |
| B4 Database tests | 38 checks passed (invitation and access-request rules, RLS, rate limit, anon blocked), all in a rolled-back transaction. |
| B6 Invitation email code | Done, switched off until `EMAIL_API_KEY` and `EMAIL_FROM` are set (Resend). Without them the Owner is told to ask the person to sign up. |
| C1 Access requests (migration `20261213000200_access_requests.sql`) | Applied. |
| C2, C3 Join with a code, "Waiting for approval", Withdraw | Done on `/onboarding`. |
| C4 Owner approves (with role) or rejects | Done in Settings, "Access requests" card, with join-code on/off and "Make a new code". |
| C5 Bell counts waiting requests for Owners | Done. |
| C6 Browser tests | 38 checks passed on desktop and phone width with throwaway users: sign-in, decline, re-invite, accept, wrong code, valid code, approve as viewer, reject, turn off, new code. No console errors, no horizontal overflow, accessibility scan clean on every new screen. All test data deleted afterwards. |
| D3 Advisors | Security: only intended notices (see below). Performance: INFO only. |

### Where the real code differs from the plan above

- **Join code lives in its own table** `company_join_settings` (owner-only read) instead of a column on `companies`. Every company member can read `companies`, so a column there would have shown the code to Viewers.
- **Public functions are `SECURITY INVOKER` wrappers** around `SECURITY DEFINER` functions in the unexposed `private` schema. The advisor therefore does not flag any exposed definer function.
- **Revoking an invitation** is an update to `status = 'revoked'` (an Owner-only policy), so history is kept.
- **One company per person (D7)**: a person who already belongs to a company cannot accept a second invitation or send a request. Declining is always allowed.
- **Rows stay on screen after an answer.** After a decline, approve or reject the row shows the confirmation and its buttons go away. It is gone on the next visit.
- Join codes are 12 characters.

### Still yours or pending

1. M1 to M10 in section 5 (Site URL, SMTP, real inbox test, protection settings). The security advisor still reports **leaked password protection is off**; that is M9.
2. Invitation emails: set `EMAIL_API_KEY` and `EMAIL_FROM` in Vercel (server only) once M3 to M5 are done.
3. D2 CAPTCHA: needs the public site key from M9. Not wired yet.
4. Set `NEXT_PUBLIC_APP_URL` in Vercel to `https://xpertscrmsystem.vercel.app` if you want it to be explicit.
5. Reset-password and confirmation emails were not exercised (they need your real inbox, M7 and M10).

### Accepted advisor notices

- `private.access_attempts`: RLS on, no policy (intended: nobody but the database functions touches it).
- `public.integration_secrets`: RLS on, no policy (intended deny-all, from Phase 2).
- Unused-index notices are expected on a database with no real traffic yet.
