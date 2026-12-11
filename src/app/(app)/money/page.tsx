import type { Metadata } from "next";
import { Pencil } from "lucide-react";
import { Can } from "@/components/can";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { KpiCard } from "@/components/ui/kpi-card";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { SampleBanner } from "@/components/ui/sample-banner";
import { GROSS_MARGIN, formatCurrency, formatMultiple, grossProfitAfterSpend, pctChange, roas } from "@/lib/metrics";
import { MONTH, OTHER_EXPENSES, accountSummary, getWindows, monthBudgets, parseRange } from "@/lib/mock-data";

export const metadata: Metadata = { title: "Money" };

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = parseRange((await searchParams).range);
  const { current: c, previous: p } = accountSummary(range);
  const budgets = monthBudgets();
  const totalBudget = budgets.reduce((s, b) => s + b.budget, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const totalProjected = budgets.reduce((s, b) => s + b.projected, 0);
  const otherTotal = OTHER_EXPENSES.reduce((s, e) => s + e.monthly, 0);

  const last30 = accountSummary("30d").current;
  const dailySpend = last30.spend / 30;
  const dailyRevenue = last30.revenue / 30;
  const nextMonthSpend = dailySpend * 31;
  const nextMonthRevenue = dailyRevenue * 31;
  const days = getWindows(range).current;
  const profit = grossProfitAfterSpend(c.revenue, c.spend);

  return (
    <>
      <PageHeader title="Money" description="Budgets, costs and what the spend returns." />
      <SampleBanner />

      <section aria-label="Return on investment" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Ad spend" value={formatCurrency(c.spend)} delta={pctChange(c.spend, p?.spend)} lowerIsBetter />
        <KpiCard label="Attributed revenue" value={formatCurrency(c.revenue)} delta={pctChange(c.revenue, p?.revenue)} />
        <KpiCard label="Return on ad spend" value={formatMultiple(roas(c.revenue, c.spend))} delta={p ? pctChange(roas(c.revenue, c.spend), roas(p.revenue, p.spend)) : null} />
        <KpiCard label="Gross profit after ads" value={formatCurrency(profit)} delta={p ? pctChange(profit, grossProfitAfterSpend(p.revenue, p.spend)) : null} hint={`${Math.round(GROSS_MARGIN * 100)}% margin assumed over ${days.end - days.start} days`} />
      </section>

      <Card>
        <CardHeader title={`Budgets: ${MONTH.label}`} description={`Day ${MONTH.daysElapsed} of ${MONTH.daysInMonth}. Spent ${formatCurrency(totalSpent)} of ${formatCurrency(totalBudget)}; on pace for ${formatCurrency(totalProjected)}.`} />
        <div className="mt-3 pb-1">
          <DataTable
            caption="Monthly budget by campaign"
            rows={budgets}
            rowKey={(r) => r.campaign.id}
            columns={[
              { header: "Campaign", primary: true, cell: (r) => r.campaign.name },
              { header: "Budget", align: "right", cell: (r) => formatCurrency(r.budget) },
              { header: "Spent", align: "right", cell: (r) => formatCurrency(r.spent) },
              {
                header: "Used",
                cell: (r) => (
                  <div className="w-28">
                    <Progress value={(r.spent / r.budget) * 100} tone={r.projected > r.budget ? "warn" : "brand"} label={`${r.campaign.name} budget used`} />
                  </div>
                ),
              },
              { header: "On pace for", align: "right", cell: (r) => formatCurrency(r.projected) },
              { header: "Status", cell: (r) => (r.projected > r.budget ? <Badge tone="warn">Over pace</Badge> : <Badge tone="good">On track</Badge>) },
              {
                header: "",
                align: "right",
                cell: (r) => (
                  <Can permission="budgets:edit">
                    <Button variant="ghost" size="sm" disabled disabledReason="Budget editing is saved to the database in Phase 2" aria-label={`Edit budget for ${r.campaign.name}`}>
                      <Pencil className="size-4" aria-hidden="true" />
                      Edit
                    </Button>
                  </Can>
                ),
              },
            ]}
          />
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Other marketing costs" description="Monthly, outside ad spend." />
          <div className="mt-3 pb-1">
            <DataTable
              caption="Other marketing costs"
              rows={OTHER_EXPENSES}
              rowKey={(r) => r.category}
              columns={[
                { header: "Category", primary: true, cell: (r) => r.category },
                { header: "Vendor", cell: (r) => r.vendor },
                { header: "Monthly", align: "right", cell: (r) => formatCurrency(r.monthly) },
              ]}
            />
            <p className="tabular border-t border-line px-4 py-3 text-right text-sm font-semibold md:px-5">Total {formatCurrency(otherTotal)} per month</p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Forecast: next 31 days" description="If spend and results continue at the last 30 days' pace." />
          <CardBody>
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
          </CardBody>
        </Card>
      </div>
    </>
  );
}
