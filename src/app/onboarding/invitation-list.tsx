"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { AuthState } from "@/app/login/actions";
import { ROLES } from "@/lib/auth/roles";
import type { MyInvitation } from "@/lib/invitations";
import { respondToInvitation } from "./actions";

function Invitation({ invitation }: { invitation: MyInvitation }) {
  const [state, action, pending] = useActionState(respondToInvitation, {} as AuthState);
  const role = ROLES.find((r) => r.role === invitation.role)?.label ?? invitation.role;
  return (
    <li className="space-y-3 rounded-lg border border-line p-3">
      <div>
        <p className="font-medium text-ink-900">{invitation.company_name}</p>
        <p className="text-sm text-ink-600">
          {invitation.invited_by_name ? `${invitation.invited_by_name} invited you` : "You were invited"} as {role}. Expires {new Date(invitation.expires_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.
        </p>
      </div>
      {!state.message && (
      <form action={action} className="flex flex-col gap-2 sm:flex-row">
        <input type="hidden" name="id" value={invitation.id} />
        <Button type="submit" name="decision" value="accept" loading={pending} className="sm:flex-1">
          Accept
        </Button>
        <Button type="submit" name="decision" value="decline" variant="secondary" disabled={pending} className="sm:flex-1">
          Decline
        </Button>
      </form>
      )}
      <div aria-live="polite">
        {state.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state.message && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">{state.message}</p>}
      </div>
    </li>
  );
}

export function InvitationList({ invitations }: { invitations: MyInvitation[] }) {
  return (
    <ul className="space-y-3" aria-label="Your invitations">
      {invitations.map((i) => (
        <Invitation key={i.id} invitation={i} />
      ))}
    </ul>
  );
}
