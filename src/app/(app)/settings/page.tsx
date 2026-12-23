import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccessRequestRow, AiLimitForm, InviteForm, JoinCodePanel, NotificationPrefsForm, RemoveMemberButton, ResendInvitationButton, RevokeInvitationButton, RoleForm, TimeZoneForm } from "@/components/settings/team-controls";
import { RoleReference } from "@/components/settings/role-reference";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ROLES } from "@/lib/auth/roles";
import { getSessionState } from "@/lib/auth/session";
import { aiBudget } from "@/lib/agents/budget";
import { emailConfigured } from "@/lib/email/send";
import { formatCurrencyCents } from "@/lib/metrics";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

const INVITE_STATUS: Record<string, string> = { accepted: "Accepted", declined: "Declined", revoked: "Cancelled" };
const roleLabel = (role: string) => ROLES.find((r) => r.role === role)?.label ?? role;

export default async function SettingsPage() {
  const state = await getSessionState();
  if (state.status !== "ready") redirect("/login");
  const { session } = state;
  const isOwner = session.role === "owner";

  const supabase = await createClient();
  const [{ data: company }, { data: members }, { data: invites }, { data: prefs }, { data: requests }, { data: joinSettings }, ai] = await Promise.all([
    supabase.from("companies").select("name, currency, timezone").eq("id", session.companyId).single(),
    supabase.from("memberships").select("user_id, role, created_at").eq("company_id", session.companyId).order("created_at", { ascending: true }),
    isOwner
      ? supabase.from("invitations").select("id, email, role, expires_at, status, responded_at").eq("company_id", session.companyId).order("created_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] as { id: string; email: string; role: string; expires_at: string; status: string; responded_at: string | null }[] }),
    supabase.from("notification_prefs").select("alerts_in_app, weekly_briefing_email, alert_emails").eq("company_id", session.companyId).eq("user_id", session.userId).maybeSingle(),
    isOwner
      ? supabase.from("access_requests").select("id, email, full_name, message, created_at").eq("company_id", session.companyId).eq("status", "pending").order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as { id: string; email: string; full_name: string | null; message: string | null; created_at: string }[] }),
    isOwner ? supabase.from("company_join_settings").select("join_code, accepts_requests").eq("company_id", session.companyId).maybeSingle() : Promise.resolve({ data: null }),
    aiBudget(supabase, session.companyId),
  ]);
  const pendingInvites = (invites ?? []).filter((i) => i.status === "pending");
  const answeredInvites = (invites ?? []).filter((i) => i.status !== "pending").slice(0, 8);

  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, full_name, email").in("id", ids) : { data: [] };
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));

  return (
    <>
      <PageHeader title="Settings" description="Company, team and roles." />

      <Card>
        <CardHeader title="Company" />
        <CardBody>
          <dl className="grid gap-4 sm:grid-cols-3">
            {[
              ["Company", company?.name ?? session.companyName],
              ["Currency", company?.currency ?? "USD"],
              ["Time zone", (company?.timezone ?? "UTC").replace(/_/g, " ")],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-ink-600">{k}</dt>
                <dd className="mt-0.5 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {isOwner && <TimeZoneForm current={company?.timezone ?? "UTC"} />}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Team" description={isOwner ? "Invite people and choose what they can do." : "The people with access to this company."} />
        <CardBody className="space-y-6">
          {isOwner && <InviteForm />}

          <ul className="divide-y divide-line" aria-label="Team members">
            {(members ?? []).map((m) => {
              const p = byId.get(m.user_id);
              const name = p?.full_name || p?.email || "Team member";
              const isMe = m.user_id === session.userId;
              return (
                <li key={m.user_id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink-900">
                      {name} {isMe && <Badge tone="brand">You</Badge>}
                    </p>
                    {p?.email && p.email !== name && <p className="truncate text-sm text-ink-600">{p.email}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isOwner ? <RoleForm userId={m.user_id} role={m.role} name={name} /> : <Badge>{roleLabel(m.role)}</Badge>}
                    {(isOwner || isMe) && <RemoveMemberButton userId={m.user_id} name={name} leaving={isMe} />}
                  </div>
                </li>
              );
            })}
          </ul>

          {isOwner && pendingInvites.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-ink-900">Waiting for an answer</h3>
              <ul className="mt-2 divide-y divide-line" aria-label="Pending invitations">
                {pendingInvites.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{i.email}</p>
                      <p className="text-xs text-ink-600">
                        {roleLabel(i.role)}, expires {new Date(i.expires_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-start gap-1">
                      <ResendInvitationButton id={i.id} email={i.email} />
                      <RevokeInvitationButton id={i.id} email={i.email} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {isOwner && answeredInvites.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-ink-900">Recent answers</h3>
              <ul className="mt-2 divide-y divide-line" aria-label="Answered invitations">
                {answeredInvites.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                    <p className="min-w-0 truncate text-sm">{i.email}</p>
                    <Badge tone={i.status === "accepted" ? "brand" : "neutral"}>{INVITE_STATUS[i.status] ?? i.status}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardBody>
      </Card>

      {isOwner && (
        <Card>
          <CardHeader title="Access requests" description="People who asked to join with your join code. Nobody gets in until you approve them." />
          <CardBody className="space-y-5">
            {joinSettings && <JoinCodePanel code={joinSettings.join_code} enabled={joinSettings.accepts_requests} />}
            {(requests ?? []).length > 0 ? (
              <ul className="divide-y divide-line" aria-label="Pending access requests">
                {(requests ?? []).map((r) => (
                  <AccessRequestRow key={r.id} id={r.id} name={r.full_name || r.email} email={r.email} message={r.message} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-600">No requests waiting.</p>
            )}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Notifications" description="Only for you. Other team members choose their own." />
        <CardBody>
          <NotificationPrefsForm alertsInApp={prefs?.alerts_in_app ?? true} weeklyEmail={prefs?.weekly_briefing_email ?? false} alertEmails={prefs?.alert_emails ?? false} emailOn={emailConfigured()} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="AI spending" description={`Claude has used about ${formatCurrencyCents(ai.spent)} of ${formatCurrencyCents(ai.cap)} this month. This is an estimate; the Anthropic Console shows the real bill.`} />
        <CardBody>{isOwner ? <AiLimitForm limit={ai.cap} /> : <p className="text-sm text-ink-600">Only an Owner can change the limit.</p>}</CardBody>
      </Card>

      <RoleReference current={session.role} />
    </>
  );
}
