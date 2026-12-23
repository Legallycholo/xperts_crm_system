import type { Metadata } from "next";
import { SessionsChart } from "@/components/charts/sessions-chart";
import { BarList } from "@/components/charts/bar-list";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { KpiCard } from "@/components/ui/kpi-card";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { PageHeader } from "@/components/ui/page-header";
import { SubTabPanel } from "@/components/ui/sub-tab-panel";
import { SampleBanner } from "@/components/ui/sample-banner";
import {
  conversionRate,
  cpc,
  ctr,
  formatCurrency,
  formatCurrencyCents,
  formatMultiple,
  formatNumber,
  formatPercent,
  pctChange,
  roas,
} from "@/lib/metrics";
import { accountSummary, analyticsSummary, campaignSummaries, conversionFunnel, dailySeries, dataThrough, deviceSplit, landingPages, locationSplit, sourceBreakdown } from "@/lib/data/compute";
import { LeadsView } from "@/components/leads/leads-view";
import { requireSession } from "@/lib/auth/guard";
import { getDataset } from "@/lib/data/load";
import { parseRange, type RangeKey } from "@/lib/data/ranges";
import type { Dataset, SplitRow } from "@/lib/data/types";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Ads & traffic" };

type Props = { searchParams: Promise<{ range?: string; view?: string }> };

export default async function MarketingPage({ searchParams }: Props) {
  const sp = await searchParams;
  const range = parseRange(sp.range);
  const view = sp.view === "analytics" || sp.view === "leads" ? sp.view : "ads";
  const [ds, session] = await Promise.all([getDataset(), requireSession()]);
  const tabs = [
    { href: `/marketing?range=${range}&view=ads`, label: "Google Ads", active: view === "ads" },
    { href: `/marketing?range=${range}&view=leads`, label: "Leads", active: view === "leads" },
    { href: `/marketing?range=${range}&view=analytics`, label: "Website", active: view === "analytics" },
    { href: `/facebook?range=${range}`, label: "Facebook", active: false },
  ];

  return (
    <>
      <PageHeader title="Ads & traffic" description="Where clicks come from, what they cost and what they return." />
      <LinkSegmented items={tabs} label="Data source" swipe size="lg" />
      {ds.isSample && <SampleBanner dataThrough={dataThrough(ds)} />}
      <SubTabPanel key={view}>{view === "ads" ? <AdsView ds={ds} range={range} /> : view === "leads" ? <LeadsView ds={ds} range={range} session={session} /> : <AnalyticsView ds={ds} range={range} />}</SubTabPanel>
    </>
  );
}

const CONNECT = (
  <ButtonLink href="/integrations" size="sm">
    Connect or import data
  </ButtonLink>
);

function AdsView({ ds, range }: { ds: Dataset; range: RangeKey }) {
  if (!ds.hasAds) return <EmptyState title="No Google Ads data yet" action={CONNECT}>Connect Google Ads, or import a campaign report (CSV) on the Integrations page, to see clicks, spend and where they come from.</EmptyState>;
  const { current: c, previous: p } = accountSummary(ds, range);
  const campaigns = campaignSummaries(ds, range)
    .map(({ campaign, current }) => ({ campaign, ...current, ctr: ctr(current.clicks, current.impressions), cpc: cpc(current.spend, current.clicks), roas: roas(current.revenue, current.spend) }))
    .sort((a, b) => b.clicks - a.clicks);

  const splitColumns = (name: string) => [
    { header: name, primary: true, cell: (r: SplitRow) => r.label },
    { header: "Clicks", align: "right" as const, cell: (r: SplitRow) => formatNumber(r.clicks) },
    { header: "Spend", align: "right" as const, cell: (r: SplitRow) => formatCurrency(r.spend) },
    { header: "Cost per click", align: "right" as const, cell: (r: SplitRow) => formatCurrencyCents(cpc(r.spend, r.clicks)) },
    { header: "Conversions", align: "right" as const, cell: (r: SplitRow) => formatNumber(r.conversions) },
  ];

  return (
    <>
      <section aria-label="Google Ads key numbers" tabIndex={0} className="kpi-row grid grid-cols-2 gap-3 lg:grid-cols-6">
        <KpiCard label="Clicks" value={formatNumber(c.clicks)} delta={pctChange(c.clicks, p?.clicks)} />
        <KpiCard label="Spend" value={formatCurrency(c.spend)} delta={pctChange(c.spend, p?.spend)} lowerIsBetter />
        <KpiCard label="Click-through rate" value={formatPercent(ctr(c.clicks, c.impressions), 2)} delta={p ? pctChange(ctr(c.clicks, c.impressions), ctr(p.clicks, p.impressions)) : null} />
        <KpiCard label="Cost per click" value={formatCurrencyCents(cpc(c.spend, c.clicks))} delta={p ? pctChange(cpc(c.spend, c.clicks), cpc(p.spend, p.clicks)) : null} lowerIsBetter />
        <KpiCard label="Conversions" value={formatNumber(c.conversions)} delta={pctChange(c.conversions, p?.conversions)} />
        <KpiCard label="Conversion rate" value={formatPercent(conversionRate(c.conversions, c.clicks), 2)} delta={p ? pctChange(conversionRate(c.conversions, c.clicks), conversionRate(p.conversions, p.clicks)) : null} />
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Where the clicks are going" description="Clicks by campaign, with what each click costs." />
          <CardBody>
            <BarList label="Clicks by campaign" items={campaigns.map((r) => ({ label: r.campaign.name, value: r.clicks, display: formatNumber(r.clicks), sub: `${formatCurrencyCents(r.cpc)} / click` }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Clicks by device" />
          <CardBody>
            <BarList label="Clicks by device" items={deviceSplit(ds, range).map((r) => ({ label: r.label, value: r.clicks, display: formatNumber(r.clicks) }))} />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Campaigns" />
        <div className="mt-3 pb-1">
          <DataTable
            caption="Google Ads campaigns"
            rows={campaigns}
            rowKey={(r) => r.campaign.id}
            columns={[
              { header: "Campaign", primary: true, cell: (r) => r.campaign.name },
              { header: "Type", cell: (r) => r.campaign.type },
              { header: "Clicks", align: "right", cell: (r) => formatNumber(r.clicks) },
              { header: "Click-through", align: "right", cell: (r) => formatPercent(r.ctr, 2) },
              { header: "Cost per click", align: "right", cell: (r) => formatCurrencyCents(r.cpc) },
              { header: "Spend", align: "right", cell: (r) => formatCurrency(r.spend) },
              { header: "Return", align: "right", cell: (r) => formatMultiple(r.roas) },
            ]}
          />
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Locations" description="Top regions by clicks." />
          <div className="mt-3 pb-1">
            <DataTable caption="Google Ads by location" rows={locationSplit(ds, range)} rowKey={(r) => r.label} columns={splitColumns("Location")} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Devices" />
          <div className="mt-3 pb-1">
            <DataTable caption="Google Ads by device" rows={deviceSplit(ds, range)} rowKey={(r) => r.label} columns={splitColumns("Device")} />
          </div>
        </Card>
      </div>
    </>
  );
}

function AnalyticsView({ ds, range }: { ds: Dataset; range: RangeKey }) {
  if (!ds.hasAnalytics) return <EmptyState title="No Google Analytics data yet" action={CONNECT}>Connect Google Analytics 4, or import a traffic report (CSV) on the Integrations page, to see sessions, sources and landing pages.</EmptyState>;
  const { current: a, previous: p } = analyticsSummary(ds, range);
  const funnel = conversionFunnel(ds, range);
  return (
    <>
      <section aria-label="Google Analytics key numbers" tabIndex={0} className="kpi-row grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Sessions" value={formatNumber(a.sessions)} delta={pctChange(a.sessions, p?.sessions)} />
        <KpiCard label="Users" value={formatNumber(a.users)} delta={pctChange(a.users, p?.users)} />
        <KpiCard label="Conversions" value={formatNumber(a.conversions)} delta={pctChange(a.conversions, p?.conversions)} />
        <KpiCard label="Conversion rate" value={formatPercent(a.sessions === 0 ? 0 : a.conversions / a.sessions, 2)} delta={p && p.sessions > 0 && a.sessions > 0 ? pctChange(a.conversions / a.sessions, p.conversions / p.sessions) : null} />
      </section>

      <Card>
        <CardHeader title="Sessions" />
        <CardBody>
          <SessionsChart data={dailySeries(ds, range)} />
        </CardBody>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Traffic sources" />
          <div className="mt-3 pb-1">
            <DataTable
              caption="Traffic sources"
              rows={sourceBreakdown(ds, range)}
              rowKey={(r) => r.label}
              columns={[
                { header: "Source / medium", primary: true, cell: (r) => r.label },
                { header: "Sessions", align: "right", cell: (r) => formatNumber(r.sessions) },
                { header: "Share", align: "right", cell: (r) => formatPercent(r.share, 0) },
                { header: "Conversions", align: "right", cell: (r) => formatNumber(r.conversions) },
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Landing pages" />
          <div className="mt-3 pb-1">
            <DataTable
              caption="Landing pages"
              rows={landingPages(ds, range)}
              rowKey={(r) => r.label}
              columns={[
                { header: "Page", primary: true, cell: (r) => r.label },
                { header: "Sessions", align: "right", cell: (r) => formatNumber(r.sessions) },
                { header: "Conversions", align: "right", cell: (r) => formatNumber(r.conversions) },
              ]}
            />
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Conversion funnel" description="How many sessions make it to each step." />
        <CardBody>
          <BarList label="Conversion funnel" items={funnel.map((s) => ({ label: s.label, value: s.value, display: formatNumber(s.value), sub: formatPercent(funnel[0].value === 0 ? 0 : s.value / funnel[0].value, 1) }))} />
        </CardBody>
      </Card>
    </>
  );
}
