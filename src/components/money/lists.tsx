import { Can } from "@/components/can";
import { AddExpenseButton, AddRevenueButton, BudgetEditor, DeleteBudgetButton, DeleteExpenseButton, DeleteRevenueButton } from "@/components/money/money-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Progress } from "@/components/ui/progress";
import type { AppSession } from "@/lib/auth/session";
import { INCOME_LABELS } from "@/lib/finance/categories";
import { spanDays, type DateSpan, type Period } from "@/lib/finance/periods";
import { formatCurrency, formatCurrencyCents } from "@/lib/metrics";
import { createClient } from "@/lib/supabase/server";

const LIMIT = 200;
type Props = { session: AppSession; period: Period; today: string };

function More({ count }: { count: number | null }) {
  if ((count ?? 0) <= LIMIT) return null;
  return (
    <p className="border-t border-line px-4 py-3 text-sm text-ink-600 md:px-5">
      Showing the newest {LIMIT} of {count}. Pick a shorter period, or use Export on the Overview tab for all of them.
    </p>
  );
}

export async function MoneyIn({ session, period, today }: Props) {
  const supabase = await createClient();
  const { data, count, error } = await supabase
    .from("revenue_entries")
    .select("id, earned_on, source, method, amount", { count: "exact" })
    .eq("company_id", session.companyId)
    .gte("earned_on", period.start)
    .lte("earned_on", period.end)
    .order("earned_on", { ascending: false })
    .limit(LIMIT);
  if (error) throw new Error(error.message);
  return (
    <Card>
      <CardHeader
        title="Cash, checks and other payments"
        description={`Recorded by hand for ${period.label}.`}
        action={
          <Can permission="budgets:edit">
            <AddRevenueButton today={today} />
          </Can>
        }
      />
      {data.length > 0 ? (
        <div className="mt-3 pb-1">
          <DataTable
            caption="Money in"
            rows={data}
            rowKey={(r) => r.id}
            columns={[
              { header: "From", primary: true, cell: (r) => r.source || "Payment" },
              { header: "Date", cell: (r) => r.earned_on },
              { header: "Paid by", cell: (r) => INCOME_LABELS[r.method] ?? r.method },
              { header: "Amount", align: "right", cell: (r) => formatCurrencyCents(Number(r.amount)) },
              {
                header: "",
                align: "right",
                cell: (r) => (
                  <Can permission="budgets:edit">
                    <DeleteRevenueButton id={r.id} summary={`${r.source || "Payment"}, ${formatCurrencyCents(Number(r.amount))} on ${r.earned_on}`} />
                  </Can>
                ),
              },
            ]}
          />
          <More count={count} />
        </div>
      ) : (
        <CardBody>
          <p className="text-sm text-ink-600">Nothing recorded for {period.label}. Add cash and check jobs here, or import a spreadsheet on the Integrations page.</p>
        </CardBody>
      )}
    </Card>
  );
}

export async function Costs({ session, period, today }: Props) {
  const supabase = await createClient();
  const { data, count, error } = await supabase
    .from("expenses")
    .select("id, spent_on, category, vendor, amount", { count: "exact" })
    .eq("company_id", session.companyId)
    .gte("spent_on", period.start)
    .lte("spent_on", period.end)
    .order("spent_on", { ascending: false })
    .limit(LIMIT);
  if (error) throw new Error(error.message);
  return (
    <Card>
      <CardHeader
        title="Costs"
        description={`Everything the business paid for in ${period.label}. Connected ad accounts are added on the Overview tab.`}
        action={
          <Can permission="budgets:edit">
            <AddExpenseButton today={today} />
          </Can>
        }
      />
      {data.length > 0 ? (
        <div className="mt-3 pb-1">
          <DataTable
            caption="Costs"
            rows={data}
            rowKey={(r) => r.id}
            columns={[
              { header: "Category", primary: true, cell: (r) => r.category },
              { header: "Date", cell: (r) => r.spent_on },
              { header: "Vendor", cell: (r) => r.vendor || "-" },
              { header: "Amount", align: "right", cell: (r) => formatCurrencyCents(Number(r.amount)) },
              {
                header: "",
                align: "right",
                cell: (r) => (
                  <Can permission="budgets:edit">
                    <DeleteExpenseButton id={r.id} summary={`${r.category}, ${formatCurrencyCents(Number(r.amount))} on ${r.spent_on}`} />
                  </Can>
                ),
              },
            ]}
          />
          <More count={count} />
        </div>
      ) : (
        <CardBody>
          <p className="text-sm text-ink-600">No costs for {period.label} yet. Add labor, chemicals, fuel, equipment and insurance here, or import a spreadsheet on the Integrations page.</p>
        </CardBody>
      )}
    </Card>
  );
}

type Line = { key: string; id: string | null; campaignId: string | null; label: string; budget: number; spent: number };

export async function Budgets({ session, period, span, running }: { session: AppSession; period: Period; span: DateSpan; running: boolean }) {
  const supabase = await createClient();
  const [{ data, error }, { data: campaigns }] = await Promise.all([
    supabase.rpc("finance_budgets", { p_company: session.companyId, p_from: period.start, p_to: period.end }),
    supabase.from("ad_campaigns").select("id, name").eq("company_id", session.companyId).order("name").limit(500),
  ]);
  if (error) throw new Error(error.message);

  // A quarter or year adds up its monthly lines; only a month can be edited, because budgets are set per month.
  const lines = new Map<string, Line>();
  for (const b of data ?? []) {
    const key = b.campaign_id ?? b.label.toLowerCase();
    const cur = lines.get(key);
    if (cur) {
      cur.budget += Number(b.budget);
      cur.spent += Number(b.spent);
    } else lines.set(key, { key, id: b.id, campaignId: b.campaign_id, label: b.label, budget: Number(b.budget), spent: Number(b.spent) });
  }
  const rows = [...lines.values()].sort((a, b) => b.budget - a.budget);
  const editable = period.kind === "month";
  const used = new Set(rows.map((r) => r.campaignId));
  const share = running ? spanDays(span) / spanDays(period) : 1;
  const projected = (r: Line) => r.spent / share;
  const status = (r: Line) => {
    if (r.spent > r.budget) return <Badge tone="bad">Over budget</Badge>;
    if (projected(r) > r.budget) return <Badge tone="warn">{r.budget > 0 ? `On pace for ${Math.round((projected(r) / r.budget - 1) * 100)}% over` : "Over pace"}</Badge>;
    return <Badge tone="good">{running ? "On track" : "Within budget"}</Badge>;
  };
  const total = rows.reduce((s, r) => s + r.budget, 0);
  const spent = rows.reduce((s, r) => s + r.spent, 0);

  return (
    <Card>
      <CardHeader
        title={`Budgets: ${period.label}`}
        description={rows.length ? `${formatCurrency(spent)} used of ${formatCurrency(total)}.` : `No budgets set for ${period.label}.`}
        action={
          editable && (
            <Can permission="budgets:edit">
              <BudgetEditor period={period.start} monthLabel={period.label} campaigns={(campaigns ?? []).filter((c) => !used.has(c.id))} />
            </Can>
          )
        }
      />
      {rows.length > 0 ? (
        <div className="mt-3 pb-1">
          <DataTable
            caption="Budget and actual"
            rows={rows}
            rowKey={(r) => r.key}
            columns={[
              { header: "Budget line", primary: true, cell: (r) => r.label },
              { header: "Budget", align: "right", cell: (r) => formatCurrency(r.budget) },
              { header: "Actual", align: "right", cell: (r) => formatCurrency(r.spent) },
              {
                header: "Used",
                cell: (r) => (
                  <div className="w-28">
                    <Progress value={r.budget === 0 ? 100 : (r.spent / r.budget) * 100} tone={projected(r) > r.budget ? "warn" : "brand"} label={`${r.label} budget used`} />
                  </div>
                ),
              },
              { header: "Status", cell: status },
              ...(editable
                ? [
                    {
                      header: "",
                      align: "right" as const,
                      cell: (r: Line) => (
                        <Can permission="budgets:edit">
                          <div className="flex justify-end gap-1">
                            <BudgetEditor period={period.start} monthLabel={period.label} campaignId={r.campaignId} label={r.label} amount={r.budget} />
                            <DeleteBudgetButton id={r.id!} label={r.label} />
                          </div>
                        </Can>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      ) : (
        <CardBody>
          <p className="text-sm text-ink-600">{editable ? "Set a monthly limit for a cost category, an ad platform or one campaign, and this table shows how much is used." : "Budgets are set month by month. Switch to Month to add one."}</p>
        </CardBody>
      )}
    </Card>
  );
}
