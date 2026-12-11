import type { Metadata } from "next";
import { DeleteFlowButton, FlowStatusForm, NewFlowButton } from "@/components/flows/flow-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { canWrite, requireSession } from "@/lib/auth/guard";
import { loadContacts } from "@/lib/crm/load";
import { parseRules, segmentMembers } from "@/lib/crm/segments";
import { describeStep, parseSteps } from "@/lib/flows/steps";
import { formatNumber } from "@/lib/metrics";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Flows" };
const TONE = { draft: "neutral", live: "good", paused: "warn" } as const;

export default async function FlowsPage() {
  const session = await requireSession();
  const writer = canWrite(session);
  const supabase = await createClient();
  const [flowRes, segRes] = await Promise.all([
    supabase.from("flows").select("id, name, segment_id, steps, status").eq("company_id", session.companyId).order("created_at", { ascending: false }),
    supabase.from("segments").select("id, name, rules").eq("company_id", session.companyId).order("name"),
  ]);
  const flows = flowRes.data ?? [];
  const segments = segRes.data ?? [];
  const contacts = flows.some((f) => f.segment_id) ? await loadContacts(supabase, session.companyId, false) : [];
  const now = new Date();
  const segmentById = new Map(segments.map((s) => [s.id, s]));

  return (
    <>
      <PageHeader title="Flows" description="Plan follow-up sequences for a segment: emails, waits and tasks." actions={writer ? <NewFlowButton segments={segments.map((s) => ({ id: s.id, name: s.name }))} /> : undefined} />
      <div role="note" className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5 text-sm text-brand-900">
        <strong className="font-semibold">Planning only.</strong> Flows are saved as plans. Sending email needs an email provider to be connected, so setting a flow to Live does not send anything yet.
      </div>

      {flows.length === 0 ? (
        <EmptyState title="No flows yet" action={writer ? <NewFlowButton segments={segments.map((s) => ({ id: s.id, name: s.name }))} /> : undefined}>
          For example: when someone clicks an ad but has not bought, send a welcome email, wait 3 days, then a reminder.
        </EmptyState>
      ) : (
        <section aria-label="Flows" className="grid gap-4 lg:grid-cols-2">
          {flows.map((f) => {
            const steps = parseSteps(f.steps) ?? [];
            const seg = f.segment_id ? segmentById.get(f.segment_id) : null;
            const size = seg ? segmentMembers(contacts, parseRules(seg.rules) ?? [], now).length : null;
            return (
              <Card key={f.id}>
                <CardBody className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-ink-900">{f.name}</h2>
                    <div className="flex items-center gap-1">
                      <Badge tone={TONE[f.status as keyof typeof TONE] ?? "neutral"}>{f.status}</Badge>
                      {writer && <DeleteFlowButton id={f.id} name={f.name} />}
                    </div>
                  </div>
                  <p className="text-sm text-ink-600">{seg ? `Audience: ${seg.name} (${formatNumber(size ?? 0)} people now)` : "No segment chosen yet"}</p>
                  <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-900">
                    {steps.map((s, i) => (
                      <li key={i}>{describeStep(s)}</li>
                    ))}
                  </ol>
                  {writer && <FlowStatusForm id={f.id} status={f.status} name={f.name} />}
                </CardBody>
              </Card>
            );
          })}
        </section>
      )}
    </>
  );
}
