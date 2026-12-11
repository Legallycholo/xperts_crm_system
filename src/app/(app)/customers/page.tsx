import type { Metadata } from "next";
import { AddContactButton, AddDealButton, DealStageForm, DeleteDealButton, DeleteSegmentButton, ImportContactsButton, NewSegmentButton, SuggestedSegmentButton } from "@/components/customers/crm-forms";
import { ContactsTable } from "@/components/customers/contacts-table";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { PageHeader } from "@/components/ui/page-header";
import { SampleBanner } from "@/components/ui/sample-banner";
import { canWrite, requireSession } from "@/lib/auth/guard";
import { loadContacts } from "@/lib/crm/load";
import { SAMPLE_CONTACTS, SAMPLE_REF_DATE, SAMPLE_SEGMENTS } from "@/lib/crm/sample";
import { describeRules, parseRules, segmentMembers, type Rule } from "@/lib/crm/segments";
import { DEAL_STAGES } from "@/lib/crm/types";
import { formatCurrency, formatNumber } from "@/lib/metrics";
import { IMPORT_KINDS } from "@/lib/import/schemas";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };

const VIEWS = [
  { value: "contacts", label: "Contacts" },
  { value: "segments", label: "Segments" },
  { value: "deals", label: "Deals" },
] as const;
type View = (typeof VIEWS)[number]["value"];
const CONTACT_IMPORT = IMPORT_KINDS.filter((k) => k.kind === "contacts");
const SHOWN = 200;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const requested = (await searchParams).view;
  const view: View = VIEWS.some((v) => v.value === requested) ? (requested as View) : "contacts";
  const session = await requireSession();
  const writer = canWrite(session);
  const supabase = await createClient();

  const [real, segmentRes, dealRes, suggestionRes] = await Promise.all([
    loadContacts(supabase, session.companyId, writer),
    supabase.from("segments").select("id, name, description, rules, ai_suggested").eq("company_id", session.companyId).order("created_at"),
    supabase.from("deals").select("id, title, stage, amount, contact_id, created_at").eq("company_id", session.companyId).order("created_at", { ascending: false }).limit(200),
    supabase.from("recommendations").select("id, subject, body").eq("company_id", session.companyId).eq("agent", "crm_segmenter").eq("status", "pending").limit(10),
  ]);

  const isSample = real.length === 0 && (segmentRes.data?.length ?? 0) === 0 && (dealRes.data?.length ?? 0) === 0;
  const contacts = isSample ? SAMPLE_CONTACTS : real;
  const now = isSample ? SAMPLE_REF_DATE : new Date();
  const segments = isSample
    ? SAMPLE_SEGMENTS.map((s) => ({ ...s, ai: false }))
    : (segmentRes.data ?? []).map((s) => ({ id: s.id, name: s.name, description: s.description ?? "", rules: parseRules(s.rules) ?? ([] as Rule[]), ai: s.ai_suggested }));
  const deals = dealRes.data ?? [];
  const suggestions = suggestionRes.data ?? [];

  const customers = contacts.filter((c) => c.stage === "customer");
  const totalValue = customers.reduce((s, c) => s + c.lifetimeValue, 0);
  const atRisk = contacts.filter((c) => c.stage === "at_risk").length;
  const contactLabel = new Map(contacts.map((c) => [c.id, c.name ?? `Contact ${c.id.slice(0, 6).toUpperCase()}`]));
  const open = deals.filter((d) => d.stage !== "won" && d.stage !== "lost");

  return (
    <>
      <PageHeader
        title="Customers"
        description="Who your customers are, where they came from and who needs attention."
        actions={
          writer && !isSample ? (
            <div className="flex flex-wrap gap-2">
              <ImportContactsButton options={CONTACT_IMPORT} />
              <AddContactButton />
            </div>
          ) : undefined
        }
      />
      {isSample && <SampleBanner dataThrough="Dec 10, 2026" />}
      {isSample && writer && (
        <div className="flex flex-wrap gap-2">
          <AddContactButton />
          <ImportContactsButton options={CONTACT_IMPORT} />
        </div>
      )}

      <section aria-label="Customer summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Contacts" value={formatNumber(contacts.length)} delta={null} />
        <KpiCard label="Customers" value={formatNumber(customers.length)} delta={null} />
        <KpiCard label="Customer lifetime value" value={formatCurrency(totalValue)} delta={null} />
        <KpiCard label="At risk" value={formatNumber(atRisk)} delta={null} lowerIsBetter hint="Contacts marked at risk" />
      </section>

      <LinkSegmented
        label="Customers view"
        items={VIEWS.map((v) => ({ href: v.value === "contacts" ? "/customers" : `/customers?view=${v.value}`, label: v.label, active: v.value === view }))}
      />

      {view === "contacts" &&
        (contacts.length === 0 ? (
          <EmptyState title="No contacts yet" action={writer ? <AddContactButton /> : undefined}>
            Add people one at a time or import a CSV file with their names and emails. Their ad clicks and orders can be logged against them.
          </EmptyState>
        ) : (
          <Card>
            <CardHeader title="Contacts" description={isSample ? "Sample people with fictional details." : `Showing ${Math.min(contacts.length, SHOWN)} of ${formatNumber(contacts.length)}, newest first.`} />
            <div className="mt-3 pb-1">
              <ContactsTable contacts={contacts.slice(0, SHOWN)} readOnly={isSample} />
            </div>
          </Card>
        ))}

      {view === "segments" && (
        <>
          {writer && !isSample && (
            <div className="flex justify-end">
              <NewSegmentButton />
            </div>
          )}
          {suggestions.length > 0 && writer && (
            <Card>
              <CardHeader title="Suggested by the CRM Segmenter" description="Created only when you say so. Run the analysis on the Agents page for new ideas." />
              <CardBody className="space-y-4">
                {suggestions.map((s) => (
                  <div key={s.id} className="flex flex-col gap-2 border-t border-line pt-3 first:border-0 first:pt-0 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="font-semibold text-ink-900">{s.subject}</p>
                      <p className="text-sm text-ink-600">{s.body}</p>
                    </div>
                    <SuggestedSegmentButton id={s.id} name={s.subject} />
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
          {segments.length === 0 ? (
            <EmptyState title="No segments yet" action={writer ? <NewSegmentButton /> : undefined}>
              A segment is a group of people who match rules, like &ldquo;clicked an ad but has not bought&rdquo;. Membership updates by itself.
            </EmptyState>
          ) : (
            <section aria-label="Segments" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {segments.map((s) => (
                <Card key={s.id}>
                  <CardBody>
                    <div className="flex items-start justify-between gap-2">
                      <p className="tabular text-2xl font-bold">{formatNumber(segmentMembers(contacts, s.rules, now).length)}</p>
                      {writer && !isSample && <DeleteSegmentButton id={s.id} name={s.name} />}
                    </div>
                    <h2 className="mt-1 font-semibold text-ink-900">
                      {s.name} {s.ai === true && <Badge tone="brand">AI suggested</Badge>}
                    </h2>
                    <p className="mt-1 text-sm text-ink-600">{s.description || describeRules(s.rules)}</p>
                    {s.description && <p className="mt-1 text-xs text-ink-600">{describeRules(s.rules)}</p>}
                  </CardBody>
                </Card>
              ))}
            </section>
          )}
        </>
      )}

      {view === "deals" && (
        <>
          <section aria-label="Deal summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Open deals" value={formatNumber(open.length)} delta={null} />
            <KpiCard label="Open value" value={formatCurrency(open.reduce((s, d) => s + Number(d.amount), 0))} delta={null} />
            <KpiCard label="Won" value={formatCurrency(deals.filter((d) => d.stage === "won").reduce((s, d) => s + Number(d.amount), 0))} delta={null} />
            <KpiCard label="Lost" value={formatNumber(deals.filter((d) => d.stage === "lost").length)} delta={null} lowerIsBetter />
          </section>
          {writer && !isSample && (
            <div className="flex justify-end">
              <AddDealButton contacts={real.slice(0, 300).map((c) => ({ id: c.id, label: contactLabel.get(c.id) ?? c.id }))} />
            </div>
          )}
          {isSample ? (
            <EmptyState title="Deals appear here">Track opportunities from new to won. Add your first contact, then add a deal.</EmptyState>
          ) : deals.length === 0 ? (
            <EmptyState title="No deals yet" action={writer ? <AddDealButton contacts={real.slice(0, 300).map((c) => ({ id: c.id, label: contactLabel.get(c.id) ?? c.id }))} /> : undefined}>
              Track opportunities from new to won.
            </EmptyState>
          ) : (
            <section aria-label="Deals" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {deals.map((d) => (
                <Card key={d.id}>
                  <CardBody className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold text-ink-900">{d.title}</h2>
                      {writer && <DeleteDealButton id={d.id} title={d.title} />}
                    </div>
                    <p className="tabular text-xl font-bold">{formatCurrency(Number(d.amount))}</p>
                    <p className="text-sm text-ink-600">{d.contact_id ? (contactLabel.get(d.contact_id) ?? "Contact") : "No contact linked"}</p>
                    {writer ? <DealStageForm id={d.id} stage={d.stage} title={d.title} /> : <Badge tone="brand">{DEAL_STAGES.find((s) => s.value === d.stage)?.label ?? d.stage}</Badge>}
                  </CardBody>
                </Card>
              ))}
            </section>
          )}
        </>
      )}
    </>
  );
}
