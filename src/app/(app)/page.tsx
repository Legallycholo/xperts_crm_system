import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { ActionBadge } from "@/components/action-badge";
import { SpendRevenueChart } from "@/components/charts/spend-revenue-chart";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { KpiCard } from "@/components/ui/kpi-card";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { SampleBanner } from "@/components/ui/sample-banner";
import {
  cpa,
  formatCurrency,
  formatCurrencyCents,
  formatMultiple,
  pctChange,
  roas,
} from "@/lib/metrics";
import { accountSummary, campaignSummaries, dailySeries, dataThrough, monthBudgets, monthInfo } from "@/lib/data/compute";
import { getDataset } from "@/lib/data/load";
import { RANGES, parseRange } from "@/lib/data/ranges";
import { requireSession } from "@/lib/auth/guard";
import { loadFinance } from "@/lib/finance/load";
import { periodContaining, todayIn } from "@/lib/finance/periods";
import { change } from "@/components/money/overview";
import { recommendations } from "@/lib/recommendations";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = parseRange((await searchParams).range);
  const rangeLabel = RANGES.find((r) => r.key === range)!.longLabel;
  const session = await requireSession();
  const [ds, money] = await Promise.all([getDataset(), loadFinance(session, periodContaining("month", todayIn(session.timeZone)))]);
  const { current: c, previous: p } = accountSummary(ds, range);
  const MONTH = monthInfo(ds);

  const recs = recommendations(ds, range);
  const shown = [...recs.filter((r) => r.action === "increase").slice(0, 3), ...recs.filter((r) => r.action === "reduce").slice(-3)];

  const budgets = monthBudgets(ds);
  const totalBudget = budgets.reduce((s, b) => s + b.budget, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const overPace = budgets.filter((b) => b.projected > b.budget);
  const losing = recs.filter((r) => r.roas < 1);

  const rows = campaignSummaries(ds, range)
    .map(({ campaign, current }) => ({ campaign, ...current, roas: roas(current.revenue, current.spend), cpa: cpa(current.spend, current.conversions) }))
    .sort((a, b) => b.roas - a.roas);

  return (
    <>
      <PageHeader title="Home" description={`Where the money is going and what it is returning. ${rangeLabel}.`} />
      {ds.isSample && <SampleBanner dataThrough={dataThrough(ds)} />}

      <section aria-label="Key numbers" tabIndex={0} className="kpi-row grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard label="Google Ads spend" value={formatCurrency(c.spend)} delta={pctChange(c.spend, p?.spend)} lowerIsBetter />
        <KpiCard label="Attributed revenue" value={formatCurrency(c.revenue)} delta={pctChange(c.revenue, p?.revenue)} />
        <KpiCard label="Return on ad spend" value={formatMultiple(roas(c.revenue, c.spend))} delta={p ? pctChange(roas(c.revenue, c.spend), roas(p.revenue, p.spend)) : null} />
        <KpiCard label="Cost per conversion" value={formatCurrencyCents(cpa(c.spend, c.conversions))} delta={p ? pctChange(cpa(c.spend, c.conversions), cpa(p.spend, p.conversions)) : null} lowerIsBetter />
        <div className="col-span-2 lg:col-span-1">
          <KpiCard
            label={money.isSample ? "Company profit this month (sample)" : "Company profit this month"}
            value={formatCurrency(money.current.profit)}
            delta={change(money.current.profit, money.previous?.profit)}
            versus="same days last month"
            hint={money.current.income > 0 && !money.current.hasCosts ? "No costs recorded yet" : "Money in minus all recorded costs"}
          />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Where to spend" description="Campaigns ranked by return on ad spend against the account average." action={<Badge tone="brand">Rule-based</Badge>} />
          <CardBody>
            <ul className="divide-y divide-line">
              {shown.map((r) => (
                <li key={r.campaign.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:gap-4">
                  <div className="sm:w-28 sm:shrink-0">
                    <ActionBadge action={r.action} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-ink-900">{r.campaign.name}</p>
                    <p className="text-sm text-ink-600">{r.reason}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <ButtonLink href="/agents" variant="secondary" size="sm">
                Open AI agents
              </ButtonLink>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Budget this month" description={`${MONTH.label}, day ${MONTH.daysElapsed} of ${MONTH.daysInMonth}`} />
          <CardBody className="space-y-4">
            <div>
              <div className="flex items-baseline justify-between">
                <p className="tabular text-2xl font-bold">{formatCurrency(totalSpent)}</p>
                <p className="tabular text-sm text-ink-600">of {formatCurrency(totalBudget)}</p>
              </div>
              <div className="mt-2">
                <Progress value={totalBudget === 0 ? 0 : (totalSpent / totalBudget) * 100} label="Budget used this month" />
              </div>
            </div>
            <div className="space-y-2" aria-label="Alerts">
              {overPace.length === 0 && losing.length === 0 && <p className="text-sm text-ink-600">Nothing needs attention.</p>}
              {overPace.length > 0 && (
                <p className="flex items-start gap-2 text-sm text-ink-900">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
                  <span>
                    <strong>{overPace.length}</strong> {overPace.length === 1 ? "campaign is" : "campaigns are"} on pace to exceed budget: {overPace.map((b) => b.label).join(", ")}.
                  </span>
                </p>
              )}
              {losing.length > 0 && (
                <p className="flex items-start gap-2 text-sm text-ink-900">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
                  <span>
                    <strong>{losing.length}</strong> {losing.length === 1 ? "campaign returns" : "campaigns return"} less than they cost: {losing.map((r) => r.campaign.name).join(", ")}.
                  </span>
                </p>
              )}
            </div>
            <ButtonLink href="/money" variant="ghost" size="sm" className="-ml-3">
              Open budgets
            </ButtonLink>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Spend vs revenue" description={rangeLabel} />
        <CardBody>
          <SpendRevenueChart data={dailySeries(ds, range)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Campaign performance" description="Best to worst by return on ad spend." />
        <div className="mt-3 pb-1">
          <DataTable
            caption="Campaign performance"
            rows={rows}
            rowKey={(r) => r.campaign.id}
            columns={[
              { header: "Campaign", primary: true, cell: (r) => r.campaign.name },
              { header: "Spend", align: "right", cell: (r) => formatCurrency(r.spend) },
              { header: "Revenue", align: "right", cell: (r) => formatCurrency(r.revenue) },
              { header: "Return", align: "right", cell: (r) => formatMultiple(r.roas) },
              { header: "Cost per conversion", align: "right", cell: (r) => formatCurrencyCents(r.cpa) },
            ]}
          />
        </div>
      </Card>
    </>
  );
}
