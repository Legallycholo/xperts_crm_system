import Link from "next/link";
import { Can } from "@/components/can";
import { DeleteRevenueButton, KeepEntryButton, LinkPaymentButton } from "@/components/money/money-forms";
import { Badge, PlatformBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { canWrite } from "@/lib/auth/guard";
import type { AppSession } from "@/lib/auth/session";
import { INCOME_LABELS } from "@/lib/finance/categories";
import { addDays, type Period } from "@/lib/finance/periods";
import { formatCurrencyCents } from "@/lib/metrics";
import { createClient } from "@/lib/supabase/server";

const LIMIT = 200;
const KIND_LABELS: Record<string, string> = { payment: "Payment", refund: "Refund", dispute: "Dispute", adjustment: "Adjustment", fee: "Stripe fee" };

export async function PossibleDuplicates({ session }: { session: AppSession }) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("finance_possible_duplicates", { p_company: session.companyId });
  if (!data?.length) return null;
  const summary = (r: { source: string; method: string; amount: number; earned_on: string }) => `${r.source || INCOME_LABELS[r.method] || "Payment"}, ${formatCurrencyCents(Number(r.amount))} on ${r.earned_on}`;
  return (
    <Card>
      <CardHeader title="Counted twice?" description="These entries were added by hand, and Stripe has a payment for the same amount within three days. Delete the entry if it is the same money." />
      <div className="mt-3 pb-1">
        <DataTable
          caption="Entries that may already be in Stripe"
          rows={data}
          rowKey={(r) => r.entry_id}
          columns={[
            { header: "Entry", primary: true, cell: (r) => r.source || INCOME_LABELS[r.method] || "Payment" },
            { header: "Date", cell: (r) => r.earned_on },
            { header: "Stripe payment", cell: (r) => r.stripe_paid_on },
            { header: "Amount", align: "right", cell: (r) => formatCurrencyCents(Number(r.amount)) },
            {
              header: "",
              align: "right",
              cell: (r) => (
                <Can permission="budgets:edit">
                  <div className="flex justify-end gap-1">
                    <KeepEntryButton id={r.entry_id} summary={summary(r)} />
                    <DeleteRevenueButton id={r.entry_id} summary={summary(r)} />
                  </div>
                </Can>
              ),
            },
          ]}
        />
      </div>
    </Card>
  );
}

export async function StripePayments({ session, period }: { session: AppSession; period: Period }) {
  const supabase = await createClient();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: session.timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  // Read a day extra on both sides, then keep the rows whose local day is inside the period.
  const [{ data, count, error }, { data: connection }] = await Promise.all([
    supabase
      .from("payments")
      .select("id, kind, amount, fee, currency, livemode, paid_at, contact_id", { count: "exact" })
      .eq("company_id", session.companyId)
      .gte("paid_at", addDays(period.start, -1))
      .lt("paid_at", addDays(period.end, 2))
      .order("paid_at", { ascending: false })
      .limit(LIMIT),
    supabase.from("integrations").select("id").eq("company_id", session.companyId).eq("provider", "stripe").maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  const rows = data.map((r) => ({ ...r, day: day.format(new Date(r.paid_at)) })).filter((r) => r.day >= period.start && r.day <= period.end);

  // Names are personal details: only people who may edit customers can load them.
  const people = canWrite(session) && rows.length > 0 ? ((await supabase.from("contact_pii").select("contact_id, full_name").eq("company_id", session.companyId).order("full_name").limit(1000)).data ?? []) : [];
  const names = new Map(people.map((p) => [p.contact_id, p.full_name]));
  const contacts = people.map((p) => ({ id: p.contact_id, name: p.full_name }));
  const unlinked = rows.filter((r) => r.kind === "payment" && !r.contact_id).length;
  const summary = (r: (typeof rows)[number]) => `${KIND_LABELS[r.kind]}, ${formatCurrencyCents(Number(r.amount))} on ${r.day}`;

  return (
    <Card>
      <CardHeader title="Stripe" description={rows.length > 0 && unlinked > 0 ? `${unlinked} ${unlinked === 1 ? "payment is" : "payments are"} not linked to a customer yet.` : "Card and bank payments, refunds and fees, read from Stripe."} action={<PlatformBadge platform="stripe" />} />
      {rows.length > 0 ? (
        <div className="mt-3 pb-1">
          <DataTable
            caption="Stripe payments"
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                header: "Type",
                primary: true,
                cell: (r) => (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    {KIND_LABELS[r.kind] ?? r.kind}
                    {!r.livemode && <Badge tone="warn">Test, not counted</Badge>}
                    {r.currency !== "usd" && <Badge tone="warn">{r.currency.toUpperCase()}, not counted</Badge>}
                  </span>
                ),
              },
              { header: "Date", cell: (r) => r.day },
              { header: "Customer", cell: (r) => (r.kind === "fee" ? "-" : r.contact_id ? (names.get(r.contact_id) ?? "Linked") : "Not linked") },
              { header: "Amount", align: "right", cell: (r) => (r.currency === "usd" ? formatCurrencyCents(Number(r.amount)) : `${Number(r.amount)} ${r.currency.toUpperCase()}`) },
              { header: "Fee", align: "right", cell: (r) => (Number(r.fee) ? formatCurrencyCents(Number(r.fee)) : "-") },
              {
                header: "",
                align: "right",
                cell: (r) =>
                  r.kind !== "fee" && (
                    <Can permission="budgets:edit">
                      <LinkPaymentButton id={r.id} summary={summary(r)} contactId={r.contact_id} contacts={contacts} />
                    </Can>
                  ),
              },
            ]}
          />
          {(count ?? 0) > LIMIT && <p className="border-t border-line px-4 py-3 text-sm text-ink-600 md:px-5">Showing the newest {LIMIT}. Pick a shorter period, or use Export on the Overview tab for all of them.</p>}
        </div>
      ) : (
        <CardBody>
          <p className="text-sm text-ink-600">
            {connection ? (
              `No Stripe activity in ${period.label}.`
            ) : (
              <>
                Stripe is not connected yet.{" "}
                <Link href="/integrations" className="font-medium text-brand-700 underline underline-offset-2">
                  Connect it on Integrations
                </Link>{" "}
                and card payments show up here by themselves.
              </>
            )}
          </p>
        </CardBody>
      )}
    </Card>
  );
}
