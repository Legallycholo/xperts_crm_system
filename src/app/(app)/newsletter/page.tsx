import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { IssueEditor } from "@/components/newsletter/issue-editor";
import { DeleteIssueButton, RemoveSubscriberButton, UpdateResultsButton } from "@/components/newsletter/newsletter-buttons";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { PageHeader } from "@/components/ui/page-header";
import { SubTabPanel } from "@/components/ui/sub-tab-panel";
import { canWrite, requireSession } from "@/lib/auth/guard";
import { formatNumber } from "@/lib/metrics";
import { CONTACT_LIMIT, missingForNewsletter } from "@/lib/newsletter/config";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validate";

export const metadata: Metadata = { title: "Newsletter" };

const SHOWN = 200;
const ISSUE_STATUS = { draft: { label: "Draft", tone: "neutral" }, sending: { label: "Sending", tone: "warn" }, sent: { label: "Sent", tone: "good" } } as const;
const PERSON_STATUS = {
  subscribed: { label: "Subscribed", tone: "good" },
  pending: { label: "Not confirmed yet", tone: "warn" },
  unsubscribed: { label: "Unsubscribed", tone: "neutral" },
  bounced: { label: "Address does not work", tone: "bad" },
  complained: { label: "Marked as spam", tone: "bad" },
} as const;

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ view?: string; edit?: string }> }) {
  const sp = await searchParams;
  const session = await requireSession();
  const writer = canWrite(session);
  const view = sp.view === "subscribers" ? "subscribers" : "issues";
  const supabase = await createClient();
  const missing = missingForNewsletter();
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: session.timeZone }) : "-");

  const countRes = await supabase.rpc("newsletter_counts", { p_company: session.companyId });
  const counts = new Map((countRes.data ?? []).map((c) => [c.status, Number(c.people)]));
  const subscribed = counts.get("subscribed") ?? 0;

  if (writer && sp.edit) {
    const { data: draft } = isUuid(sp.edit) ? await supabase.from("newsletter_issues").select("id, subject, preview, body").eq("company_id", session.companyId).eq("id", sp.edit).eq("status", "draft").maybeSingle() : { data: null };
    if (draft || sp.edit === "new")
      return (
        <>
          <PageHeader title={draft ? "Edit newsletter" : "New newsletter"} description="Write it, check the preview, send yourself a test, then send it to your list." />
          {/* No key: the first save turns "new" into an id, and the editor must keep what is being typed. */}
          <IssueEditor id={draft?.id ?? null} initial={draft ? { subject: draft.subject, preview: draft.preview, body: draft.body } : { subject: "", preview: "", body: "" }} subscribers={subscribed} ready={missing.length === 0} />
        </>
      );
    return (
      <EmptyState title="This newsletter cannot be edited" action={<ButtonLink href="/newsletter">Back to newsletters</ButtonLink>}>
        It was already sent, is being sent, or was deleted.
      </EmptyState>
    );
  }

  const [issueRes, peopleRes] = await Promise.all([
    supabase.from("newsletter_issues").select("id, subject, status, recipients, delivered, bounced, complained, unsubscribed, updated_at, sent_at").eq("company_id", session.companyId).order("created_at", { ascending: false }).limit(100),
    writer && view === "subscribers" ? supabase.from("newsletter_subscribers").select("id, email, status, created_at, confirmed_at").eq("company_id", session.companyId).order("created_at", { ascending: false }).limit(SHOWN) : null,
  ]);
  const issues = issueRes.data ?? [];
  const people = peopleRes?.data ?? [];
  const total = [...counts.values()].reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader
        title="Newsletter"
        description="People who signed up on your website, and the newsletters you send them."
        actions={
          writer ? (
            <>
              {missing.length === 0 && <UpdateResultsButton />}
              <ButtonLink href="/newsletter?edit=new">
                <Plus className="size-4" aria-hidden="true" />
                Write a newsletter
              </ButtonLink>
            </>
          ) : undefined
        }
      />
      {(countRes.error || issueRes.error || peopleRes?.error) && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Part of this page could not be loaded, so numbers may be missing. Please refresh.
        </p>
      )}
      {missing.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-ink-900">
          You can write drafts now, but sign-ups and sending start only after these settings are added in Vercel: {missing.join(", ")}.
        </p>
      )}
      {subscribed >= CONTACT_LIMIT * 0.9 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-ink-900">
          You have {formatNumber(subscribed)} subscribers. The free Resend plan holds {formatNumber(CONTACT_LIMIT)}, so upgrade it soon or new people cannot be added.
        </p>
      )}

      <section aria-label="Subscriber summary" tabIndex={0} className="kpi-row grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Subscribers" value={formatNumber(subscribed)} delta={null} hint="Confirmed their email" />
        <KpiCard label="Not confirmed yet" value={formatNumber(counts.get("pending") ?? 0)} delta={null} hint="Get nothing until they confirm" />
        <KpiCard label="Unsubscribed" value={formatNumber(counts.get("unsubscribed") ?? 0)} delta={null} />
        <KpiCard label="Newsletters sent" value={formatNumber(issues.filter((i) => i.status === "sent").length)} delta={null} />
      </section>

      <LinkSegmented
        swipe
        size="lg"
        label="Newsletter view"
        items={[
          { href: "/newsletter", label: "Newsletters", active: view === "issues" },
          { href: "/newsletter?view=subscribers", label: "Subscribers", active: view === "subscribers" },
        ]}
      />

      <SubTabPanel key={view}>
        {view === "issues" &&
          (issues.length === 0 ? (
            <EmptyState title="No newsletters yet" action={writer ? <ButtonLink href="/newsletter?edit=new">Write the first one</ButtonLink> : undefined}>
              Write one, send yourself a test, then send it to everyone who confirmed their email.
            </EmptyState>
          ) : (
            <Card>
              <CardHeader title="Newsletters" description="Newest first. Results update once a day, or when you press Update results." />
              <div className="mt-3 pb-1">
                <DataTable
                  caption="Newsletters"
                  rows={issues}
                  rowKey={(r) => r.id}
                  columns={[
                    { header: "Subject", primary: true, cell: (r) => r.subject },
                    { header: "Status", cell: (r) => <Badge tone={ISSUE_STATUS[r.status as keyof typeof ISSUE_STATUS].tone}>{ISSUE_STATUS[r.status as keyof typeof ISSUE_STATUS].label}</Badge> },
                    { header: "Date", cell: (r) => date(r.sent_at ?? r.updated_at) },
                    { header: "Sent to", align: "right", cell: (r) => (r.status === "draft" ? "-" : formatNumber(r.recipients)) },
                    { header: "Delivered", align: "right", cell: (r) => (r.status === "sent" ? formatNumber(r.delivered) : "-") },
                    { header: "Bounced", align: "right", cell: (r) => (r.status === "sent" ? formatNumber(r.bounced) : "-") },
                    { header: "Spam reports", align: "right", cell: (r) => (r.status === "sent" ? formatNumber(r.complained) : "-") },
                    { header: "Unsubscribed", align: "right", cell: (r) => (r.status === "sent" ? formatNumber(r.unsubscribed) : "-") },
                    ...(writer
                      ? [
                          {
                            header: "Actions",
                            align: "right" as const,
                            cell: (r: (typeof issues)[number]) =>
                              r.status === "draft" ? (
                                <div className="flex justify-end gap-1 max-md:justify-start">
                                  <ButtonLink variant="ghost" size="sm" href={`/newsletter?edit=${r.id}`} aria-label={`Edit ${r.subject}`}>
                                    Edit
                                  </ButtonLink>
                                  <DeleteIssueButton id={r.id} subject={r.subject} />
                                </div>
                              ) : (
                                "-"
                              ),
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            </Card>
          ))}

        {view === "subscribers" &&
          (!writer ? (
            <Card>
              <CardBody>
                <p className="text-sm text-ink-600">Email addresses are hidden for the Viewer role. The database does not send them to your account.</p>
              </CardBody>
            </Card>
          ) : people.length === 0 ? (
            <EmptyState title="No sign-ups yet">When someone signs up on your website and confirms their email, they appear here.</EmptyState>
          ) : (
            <Card>
              <CardHeader title="Subscribers" description={`Showing ${formatNumber(people.length)} of ${formatNumber(total)}, newest first.`} />
              <div className="mt-3 pb-1">
                <DataTable
                  caption="Subscribers"
                  rows={people}
                  rowKey={(r) => r.id}
                  columns={[
                    { header: "Email", primary: true, cell: (r) => <span className="break-all">{r.email}</span> },
                    { header: "Status", cell: (r) => <Badge tone={PERSON_STATUS[r.status as keyof typeof PERSON_STATUS].tone}>{PERSON_STATUS[r.status as keyof typeof PERSON_STATUS].label}</Badge> },
                    { header: "Signed up", cell: (r) => date(r.created_at) },
                    { header: "Confirmed", cell: (r) => date(r.confirmed_at) },
                    { header: "Actions", align: "right", cell: (r) => <RemoveSubscriberButton id={r.id} email={r.email} /> },
                  ]}
                />
              </div>
            </Card>
          ))}
      </SubTabPanel>
    </>
  );
}
