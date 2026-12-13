import type { Metadata } from "next";
import { Can } from "@/components/can";
import { AddExpenseButton, AddRevenueButton, BudgetEditor, DeleteBudgetButton, DeleteExpenseButton, DeleteRevenueButton } from "@/components/money/money-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { SampleBanner } from "@/components/ui/sample-banner";
import { requireSession } from "@/lib/auth/guard";
import { accountSummary, dataThrough, dataThroughIso, expensesByCategory, getWindows, monthBudgets, monthInfo } from "@/lib/data/compute";
import { getDataset } from "@/lib/data/load";
import { parseRange } from "@/lib/data/ranges";
import { GROSS_MARGIN, formatCurrency, formatCurrencyCents, formatMultiple, grossProfitAfterSpend, pctChange, roas } from "@/lib/metrics";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Money" };

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = parseRange((await searchParams).range);
  const session = await requireSession();
  const ds = await getDataset();
  const month = monthInfo(ds);
  const today = dataThroughIso(ds);
  const { current: c, previous: p } = accountSummary(ds, range);

  const supabase = await createClient();
  const [expenseRes, revenueRes] = await Promise.all([
    supabase.from("expenses").select("id, spent_on, category, vendor, amount").eq("company_id", session.companyId).order("spent_on", { ascending: false }).limit(50),
    supabase.from("revenue_entries").select("id, earned_on, source, amount").eq("company_id", session.companyId).order("earned_on", { ascending: false }).limit(25),
  ]);
  const expenses = expenseRes.data ?? [];
  const revenue = revenueRes.data ?? [];

  const lines = monthBudgets(ds);
  const budgeted = new Set(lines.map((l) => l.campaignId).filter(Boolean));
  // Campaigns that spent this month without a budget line, so a budget can be set for them.
  const unbudgeted = ds.isSample ? [] : ds.campaigns.filter((camp) => !budgeted.has(camp.id));
  const totalBudget = lines.reduce((s, b) => s + b.budget, 0);
  const totalSpent = lines.reduce((s, b) => s + b.spent, 0);
  const totalProjected = lines.reduce((s, b) => s + b.projected, 0);

  const last30 = accountSummary(ds, "30d").current;
  const nextMonthSpend = (last30.spend / 30) * 31;
  const nextMonthRevenue = (last30.revenue / 30) * 31;
  const days = getWindows(ds, range).current;
  const profit = grossProfitAfterSpend(c.revenue, c.spend);
  const costs = expensesByCategory(ds);
  const costsTotal = costs.reduce((s, e) => s + e.total, 0);
  const monthRevenueEntries = revenue.filter((r) => r.earned_on >= month.start).reduce((s, r) => s + Number(r.amount), 0);

  return (
    <>
      <PageHeader title="Money" description="Budgets, costs and what the spend returns." />
      {ds.isSample && <SampleBanner dataThrough={dataThrough(ds)} />}

      {ds.hasAds ? (
        <section aria-label="Return on investment" tabIndex={0} className="kpi-row grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard label="Ad spend" value={formatCurrency(c.spend)} delta={pctChange(c.spend, p?.spend)} lowerIsBetter />
          <KpiCard label="Attributed revenue" value={formatCurrency(c.revenue)} delta={pctChange(c.revenue, p?.revenue)} />
          <KpiCard label="Return on ad spend" value={formatMultiple(roas(c.revenue, c.spend))} delta={p ? pctChange(roas(c.revenue, c.spend), roas(p.revenue, p.spend)) : null} />
          <KpiCard label="Gross profit after ads" value={formatCurrency(profit)} delta={p ? pctChange(profit, grossProfitAfterSpend(p.revenue, p.spend)) : null} hint={`${Math.round(GROSS_MARGIN * 100)}% margin assumed over ${days.end - days.start} days`} />
        </section>
      ) : (
        <EmptyState title="No ad results yet">Connect Google Ads or import an ad report on the Integrations page to see spend, revenue and return here. You can already track expenses and revenue below.</EmptyState>
      )}

      <Card>
        <CardHeader
          title={`Budgets: ${month.label}`}
          description={lines.length ? `Day ${month.daysElapsed} of ${month.daysInMonth}. Spent ${formatCurrency(totalSpent)} of ${formatCurrency(totalBudget)}; on pace for ${formatCurrency(totalProjected)}.` : "No budgets set for this month yet."}
          action={
            !ds.isSample && (
              <Can permission="budgets:edit">
                <BudgetEditor period={month.start} monthLabel={month.label} campaigns={unbudgeted.map((u) => ({ id: u.id, name: u.name }))} />
              </Can>
            )
          }
        />
        {lines.length > 0 ? (
          <div className="mt-3 pb-1">
            <DataTable
              caption="Monthly budget"
              rows={lines}
              rowKey={(r) => r.id}
              columns={[
                { header: "Budget line", primary: true, cell: (r) => r.label },
                { header: "Budget", align: "right", cell: (r) => formatCurrency(r.budget) },
                { header: "Spent", align: "right", cell: (r) => formatCurrency(r.spent) },
                {
                  header: "Used",
                  cell: (r) => (
                    <div className="w-28">
                      <Progress value={r.budget === 0 ? 100 : (r.spent / r.budget) * 100} tone={r.projected > r.budget ? "warn" : "brand"} label={`${r.label} budget used`} />
                    </div>
                  ),
                },
                { header: "On pace for", align: "right", cell: (r) => formatCurrency(r.projected) },
                { header: "Status", cell: (r) => (r.projected > r.budget ? <Badge tone="warn">Over pace</Badge> : <Badge tone="good">On track</Badge>) },
                {
                  header: "",
                  align: "right",
                  cell: (r) =>
                    ds.isSample ? null : (
                      <Can permission="budgets:edit">
                        <div className="flex justify-end gap-1">
                          <BudgetEditor period={month.start} monthLabel={month.label} campaignId={r.campaignId} label={r.label} amount={r.budget} />
                          <DeleteBudgetButton id={r.id} label={r.label} />
                        </div>
                      </Can>
                    ),
                },
              ]}
            />
          </div>
        ) : (
          <CardBody>
            <p className="text-sm text-ink-600">Set a monthly budget per campaign or cost category and this table shows how much is used and where spend is heading.</p>
          </CardBody>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Other marketing costs" description={`${month.label}, outside ad spend.`} />
          <div className="mt-3 pb-1">
            {costs.length > 0 ? (
              <>
                <DataTable
                  caption="Other marketing costs this month"
                  rows={costs}
                  rowKey={(r) => `${r.category}|${r.vendor}`}
                  columns={[
                    { header: "Category", primary: true, cell: (r) => r.category },
                    { header: "Vendor", cell: (r) => r.vendor || "-" },
                    { header: "This month", align: "right", cell: (r) => formatCurrency(r.total) },
                  ]}
                />
                <p className="tabular border-t border-line px-4 py-3 text-right text-sm font-semibold md:px-5">Total {formatCurrency(costsTotal)} this month</p>
              </>
            ) : (
              <p className="px-4 pb-3 text-sm text-ink-600 md:px-5">No expenses recorded for {month.label}.</p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Forecast: next 31 days" description="If spend and results continue at the last 30 days' pace." />
          <CardBody>
            {ds.hasAds ? (
              <>
                <dl className="grid grid-cols-3 gap-3">
                  <div>
                    <dt className="text-sm text-ink-600">Spend</dt>
                    <dd className="tabular mt-1 text-xl font-bold">{formatCurrency(nextMonthSpend)}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-ink-600">Revenue</dt>
                    <dd className="tabular mt-1 text-xl font-bold">{formatCurrency(nextMonthRevenue)}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-ink-600">Gross profit after ads</dt>
                    <dd className="tabular mt-1 text-xl font-bold">{formatCurrency(grossProfitAfterSpend(nextMonthRevenue, nextMonthSpend))}</dd>
                  </div>
                </dl>
                <p className="mt-4 text-sm text-ink-600">A straight-line projection for planning only. It does not account for seasonality or budget changes.</p>
              </>
            ) : (
              <p className="text-sm text-ink-600">The forecast appears once ad results are connected or imported.</p>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Expenses"
          description="Everything you have recorded, newest first."
          action={
            <Can permission="budgets:edit">
              <AddExpenseButton today={today} />
            </Can>
          }
        />
        {expenses.length > 0 ? (
          <div className="mt-3 pb-1">
            <DataTable
              caption="Expenses"
              rows={expenses}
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
          </div>
        ) : (
          <CardBody>
            <p className="text-sm text-ink-600">No expenses yet. Add one here, or import a spreadsheet on the Integrations page.</p>
          </CardBody>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Revenue"
          description={`Recorded sales and payments. ${formatCurrency(monthRevenueEntries)} in ${month.label}.`}
          action={
            <Can permission="budgets:edit">
              <AddRevenueButton today={today} />
            </Can>
          }
        />
        {revenue.length > 0 ? (
          <div className="mt-3 pb-1">
            <DataTable
              caption="Revenue entries"
              rows={revenue}
              rowKey={(r) => r.id}
              columns={[
                { header: "Source", primary: true, cell: (r) => r.source || "Revenue" },
                { header: "Date", cell: (r) => r.earned_on },
                { header: "Amount", align: "right", cell: (r) => formatCurrencyCents(Number(r.amount)) },
                {
                  header: "",
                  align: "right",
                  cell: (r) => (
                    <Can permission="budgets:edit">
                      <DeleteRevenueButton id={r.id} summary={`${r.source || "Revenue"}, ${formatCurrencyCents(Number(r.amount))} on ${r.earned_on}`} />
                    </Can>
                  ),
                },
              ]}
            />
          </div>
        ) : (
          <CardBody>
            <p className="text-sm text-ink-600">No revenue entries yet. Ad-attributed revenue comes from Google Ads conversion value; add your own sales or payments here.</p>
          </CardBody>
        )}
      </Card>
    </>
  );
}
