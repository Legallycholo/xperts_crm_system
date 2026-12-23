"use client";

import { useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { changeRole, decideAccessRequest, inviteMember, regenerateJoinCode, removeMember, resendInvitation, revokeInvitation, saveAiLimit, saveNotificationPrefs, saveTimeZone, setJoinRequestsEnabled, type TeamState } from "@/app/(app)/settings/actions";
import { ROLES, type Role } from "@/lib/auth/roles";

const INITIAL: TeamState = {};
const SELECT = "h-11 rounded-lg border border-line bg-white px-3 text-base text-ink-900 focus:border-brand-600 md:h-9 md:text-sm";

function Notice({ state }: { state: TeamState }) {
  if (state.error)
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
        {state.error}
      </p>
    );
  if (state.message) return <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">{state.message}</p>;
  return null;
}

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteMember, INITIAL);
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5">
          <label htmlFor="invite-email" className="text-sm font-medium text-ink-900">
            Email to invite
          </label>
          <input id="invite-email" name="email" type="email" inputMode="email" required className="h-11 w-full rounded-lg border border-line bg-white px-3 text-base focus:border-brand-600" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="invite-role" className="text-sm font-medium text-ink-900">
            Role
          </label>
          <select id="invite-role" name="role" defaultValue="viewer" className={`${SELECT} w-full sm:w-40 md:h-11 md:text-base`}>
            {ROLES.map((r) => (
              <option key={r.role} value={r.role}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" loading={pending}>
          <UserPlus className="size-4" aria-hidden="true" />
          Invite
        </Button>
      </div>
      <div aria-live="polite">
        <Notice state={state} />
      </div>
    </form>
  );
}

export function RoleForm({ userId, role, name }: { userId: string; role: Role; name: string }) {
  const [state, action, pending] = useActionState(changeRole, INITIAL);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="user_id" value={userId} />
      <label htmlFor={`role-${userId}`} className="sr-only">
        Role for {name}
      </label>
      <select id={`role-${userId}`} name="role" defaultValue={role} className={SELECT}>
        {ROLES.map((r) => (
          <option key={r.role} value={r.role}>
            {r.label}
          </option>
        ))}
      </select>
      <Button type="submit" variant="secondary" size="sm" loading={pending}>
        Save
      </Button>
      <div aria-live="polite" className="w-full empty:hidden">
        {state.error && <Notice state={state} />}
      </div>
    </form>
  );
}

export function RemoveMemberButton({ userId, name, leaving }: { userId: string; name: string; leaving: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(removeMember, INITIAL);
  const verb = leaving ? "Leave company" : "Remove";
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label={leaving ? "Leave company" : `Remove ${name}`}>
        {verb}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={leaving ? "Leave this company?" : `Remove ${name}?`}>
        <form action={action} className="space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <input type="hidden" name="user_id" value={userId} />
          <p className="text-sm text-ink-600">{leaving ? "You will lose access to this company's data." : "They will lose access to this company's data straight away."}</p>
          <Notice state={state} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" loading={pending}>
              {verb}
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}

export function ResendInvitationButton({ id, email }: { id: string; email: string }) {
  const [state, action, pending] = useActionState(resendInvitation, INITIAL);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm" loading={pending} aria-label={`Send the invitation email to ${email} again`}>
        Send again
      </Button>
      <div aria-live="polite">
        {state.error && <p className="max-w-32 text-xs text-red-700">{state.error}</p>}
        {state.message && <p className="max-w-32 text-xs text-brand-900">{state.message}</p>}
      </div>
    </form>
  );
}

export function RevokeInvitationButton({ id, email }: { id: string; email: string }) {
  const [state, action, pending] = useActionState(revokeInvitation, INITIAL);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm" loading={pending} aria-label={`Cancel invitation for ${email}`}>
        Cancel
      </Button>
      {state.error && <p className="text-xs text-red-700">{state.error}</p>}
    </form>
  );
}

export function AiLimitForm({ limit }: { limit: number }) {
  const [state, action, pending] = useActionState(saveAiLimit, INITIAL);
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1.5 sm:w-56">
          <label htmlFor="ai-limit" className="text-sm font-medium text-ink-900">
            Monthly limit in dollars
          </label>
          <input id="ai-limit" name="ai_limit" type="number" inputMode="decimal" min={0} max={1000} step="0.01" required key={limit} defaultValue={limit} aria-describedby="ai-limit-hint" className="h-11 w-full rounded-lg border border-line bg-white px-3 text-base focus:border-brand-600" />
        </div>
        <Button type="submit" variant="secondary" loading={pending}>
          Save limit
        </Button>
      </div>
      <p id="ai-limit-hint" className="text-xs text-ink-600">
        At the limit, answers come from the built-in rules until next month. Enter 0 to turn Claude off.
      </p>
      <div aria-live="polite">
        <Notice state={state} />
      </div>
    </form>
  );
}

export function NotificationPrefsForm({ alertsInApp, weeklyEmail, alertEmails, emailOn }: { alertsInApp: boolean; weeklyEmail: boolean; alertEmails: boolean; emailOn: boolean }) {
  const [state, action, pending] = useActionState(saveNotificationPrefs, INITIAL);
  const box = "mt-0.5 size-5 shrink-0 accent-brand-600";
  return (
    <form action={action} className="space-y-4">
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="alerts_in_app" defaultChecked={alertsInApp} className={box} />
        <span>
          <span className="font-medium text-ink-900">Show alerts and suggestions in the bell</span>
          <span className="block text-ink-600">The number on the bell counts open alerts and suggestions waiting for a decision.</span>
        </span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="weekly_briefing_email" defaultChecked={weeklyEmail} className={box} />
        <span>
          <span className="font-medium text-ink-900">Email me the weekly briefing</span>
          <span className="block text-ink-600">Every Monday: money, leads and what changed.</span>
        </span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="alert_emails" defaultChecked={alertEmails} className={box} />
        <span>
          <span className="font-medium text-ink-900">Email me important alerts</span>
          <span className="block text-ink-600">At most one email a day, only when something dropped or jumped.</span>
        </span>
      </label>
      {!emailOn && <p className="text-sm text-ink-600">Emails start once an email key is added to the server. Your choice is saved now.</p>}
      <Notice state={state} />
      <Button type="submit" loading={pending}>
        Save preferences
      </Button>
    </form>
  );
}

export function AccessRequestRow({ id, name, email, message }: { id: string; name: string; email: string; message: string | null }) {
  const [state, action, pending] = useActionState(decideAccessRequest, INITIAL);
  return (
    <li className="space-y-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="truncate font-medium text-ink-900">{name}</p>
        <p className="truncate text-sm text-ink-600">{email}</p>
        {message && <p className="mt-1 text-sm text-ink-900">&ldquo;{message}&rdquo;</p>}
      </div>
      {!state.ok && (
      <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input type="hidden" name="id" value={id} />
        <label htmlFor={`req-role-${id}`} className="sr-only">
          Role for {name}
        </label>
        <select id={`req-role-${id}`} name="role" defaultValue="viewer" className={SELECT}>
          {ROLES.map((r) => (
            <option key={r.role} value={r.role}>
              {r.label}
            </option>
          ))}
        </select>
        <Button type="submit" name="decision" value="approve" loading={pending} size="sm">
          Approve
        </Button>
        <Button type="submit" name="decision" value="reject" variant="secondary" size="sm" disabled={pending}>
          Reject
        </Button>
      </form>
      )}
      <div aria-live="polite" className="empty:hidden">
        <Notice state={state} />
      </div>
    </li>
  );
}

export function JoinCodePanel({ code, enabled }: { code: string; enabled: boolean }) {
  const [toggleState, toggleAction, toggling] = useActionState(setJoinRequestsEnabled, INITIAL);
  const [regenState, regenAction, regenerating] = useActionState(regenerateJoinCode, INITIAL);
  return (
    <div className="space-y-3 rounded-lg border border-line p-3">
      <form action={toggleAction} className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="enabled" defaultChecked={enabled} className="mt-0.5 size-5 shrink-0 accent-brand-600" />
          <span>
            <span className="font-medium text-ink-900">Let people ask to join with a join code</span>
            <span className="block text-ink-600">Off by default. Every request still needs your approval.</span>
          </span>
        </label>
        <Button type="submit" variant="secondary" size="sm" loading={toggling}>
          Save
        </Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-600">
          Join code: <code className="rounded bg-brand-50 px-2 py-1 font-mono text-sm text-ink-900">{code}</code>
        </p>
        <form action={regenAction}>
          <Button type="submit" variant="ghost" size="sm" loading={regenerating}>
            Make a new code
          </Button>
        </form>
      </div>
      <div aria-live="polite" className="space-y-2 empty:hidden">
        <Notice state={toggleState} />
        <Notice state={regenState} />
      </div>
    </div>
  );
}

const US_ZONES = [
  ["America/New_York", "Eastern"],
  ["America/Chicago", "Central"],
  ["America/Denver", "Mountain"],
  ["America/Phoenix", "Arizona (no daylight saving)"],
  ["America/Los_Angeles", "Pacific"],
  ["America/Anchorage", "Alaska"],
  ["Pacific/Honolulu", "Hawaii"],
  ["America/Puerto_Rico", "Puerto Rico (Atlantic)"],
];

export function TimeZoneForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState(saveTimeZone, INITIAL);
  const known = US_ZONES.some(([zone]) => zone === current);
  return (
    <form action={action} className="mt-5 space-y-3 border-t border-line pt-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1.5 sm:w-72">
          <label htmlFor="timezone" className="text-sm font-medium text-ink-900">
            Change time zone
          </label>
          <select id="timezone" name="timezone" key={current} defaultValue={current} aria-describedby="timezone-hint" className={`${SELECT} w-full md:h-11 md:text-base`}>
            {!known && <option value={current}>{current.replace(/_/g, " ")}</option>}
            {US_ZONES.map(([zone, label]) => (
              <option key={zone} value={zone}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="secondary" loading={pending}>
          Save time zone
        </Button>
      </div>
      <p id="timezone-hint" className="text-xs text-ink-600">
        Decides which day, month and quarter a payment counts in.
      </p>
      <div aria-live="polite">
        <Notice state={state} />
      </div>
    </form>
  );
}
