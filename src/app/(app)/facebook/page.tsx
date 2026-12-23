import type { Metadata } from "next";
import Link from "next/link";
import { BarList } from "@/components/charts/bar-list";
import { SpendLeadsChart } from "@/components/charts/spend-leads-chart";
import { AdGrid } from "@/components/facebook/ad-grid";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { PageHeader } from "@/components/ui/page-header";
import { SampleBanner } from "@/components/ui/sample-banner";
import { requireSession } from "@/lib/auth/guard";
import { parseRange } from "@/lib/data/ranges";
import { groupTrend, loadFacebook } from "@/lib/facebook/load";
import type { Breakdown } from "@/lib/facebook/summary";
import { formatCurrency, formatCurrencyCents, formatNumber, formatPercent, pctChange, safeDiv } from "@/lib/metrics";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Facebook" };

const SHOW = [["all", "All ads"], ["video", "Videos"], ["winner", "Winners"], ["tired", "Getting tired"]] as const;
const MIN = [20, 50, 100, 250];

export default async function FacebookPage({ searchParams }: { searchParams: Promise<{ range?: string; show?: string; campaign?: string; min?: string }> }) {
  const sp = await searchParams;
  const range = parseRange(sp.range);
  const show = SHOW.find(([k]) => k === sp.show)?.[0] ?? "all";
  const min = MIN.includes(Number(sp.min)) ? Number(sp.min) : undefined;
  const session = await requireSession();
  const supabase = await createClient();
  const [fb, { data: account }] = await Promise.all([
    loadFacebook(supabase, session.companyId, range, min),
    supabase.from("integrations").select("external_account_id").eq("company_id", session.companyId).eq("provider", "meta_ads").maybeSingle(),
  ]);
  const { current: c, previous: p } = fb;
  const campaigns = [...new Set(fb.ads.map((a) => a.campaign_name).filter(Boolean))].sort();
  const campaign = campaigns.includes(sp.campaign ?? "") ? sp.campaign! : "";
  const ads = fb.ads.filter((a) => (!campaign || a.campaign_name === campaign) && (show === "all" || (show === "video" ? a.creative_type === "video" : show === "winner" ? a.verdict === "winner" : a.tired !== null)));
  const href = (change: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ range, show, campaign, min: min ? String(min) : "", ...change }).filter(([, v]) => v));
    return `/facebook?${q}`;
  };
  const cpl = c.leads > 0 ? c.spend / c.leads : null;
  const prevCpl = p && p.leads > 0 ? p.spend / p.leads : null;
  const part = (d: string) => fb.breakdown.filter((b) => b.dimension === d);
  const through = new Date(`${fb.through}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <PageHeader title="Facebook" description={`Facebook and Instagram ads: which videos bring in leads, and what each lead costs. Through ${through}.`} />
      {fb.isSample && <SampleBanner dataThrough={through} what="your Facebook ad account" />}

      <section aria-label="Facebook key numbers" tabIndex={0} className="kpi-row grid grid-cols-2 gap-3 lg:grid-cols-6">
        <KpiCard label="Spend" value={formatCurrency(c.spend)} delta={pctChange(c.spend, p?.spend)} lowerIsBetter />
        <KpiCard label="Leads" value={formatNumber(c.leads)} delta={pctChange(c.leads, p?.leads)} hint="Forms, new messages and calls" />
        <KpiCard label="Cost per lead" value={cpl === null ? "-" : formatCurrencyCents(cpl)} delta={cpl === null || prevCpl === null ? null : pctChange(cpl, prevCpl)} lowerIsBetter />
        <KpiCard label="People reached" value={fb.reach ? formatNumber(fb.reach.reach) : "-"} delta={null} hint={fb.reach ? `Seen ${fb.reach.frequency.toFixed(1)} times each` : undefined} />
        <KpiCard label="Clicked" value={formatPercent(safeDiv(c.link_clicks, c.impressions), 2)} delta={p ? pctChange(safeDiv(c.link_clicks, c.impressions), safeDiv(p.link_clicks, p.impressions)) : null} hint="Link clicks, out of times shown" />
        <KpiCard label="Winning ads" value={formatNumber(fb.ads.filter((a) => a.verdict === "winner").length)} delta={null} hint={`Of ${fb.ads.length} that ran`} />
      </section>

      <Card>
        <CardHeader title="Which ads work best" description={`Ranked by cost per result against ads with the same goal. An ad is judged once it has spent ${formatCurrency(fb.minSpend)}.`} />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <LinkSegmented label="Which ads to show" items={SHOW.map(([k, label]) => ({ href: href({ show: k }), label, active: k === show }))} />
            <LinkSegmented label="Smallest spend before an ad is judged" items={[{ href: href({ min: "" }), label: "Auto", ariaLabel: "Automatic smallest spend", active: !min }, ...MIN.map((m) => ({ href: href({ min: String(m) }), label: `$${m}+`, active: m === min }))]} />
          </div>
          {campaigns.length > 1 && (
            <nav aria-label="Campaign" data-swipe-ignore className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {["", ...campaigns].map((name) => (
                <Link key={name} href={href({ campaign: name })} scroll={false} aria-current={name === campaign ? "true" : undefined} className={`inline-flex h-9 shrink-0 items-center rounded-full px-3 text-sm ring-1 ring-inset ${name === campaign ? "bg-brand-100 font-medium text-brand-700 ring-brand-300" : "bg-white text-ink-600 ring-line hover:text-brand-700"}`}>
                  {name || "All campaigns"}
                </Link>
              ))}
            </nav>
          )}
          {ads.length ? <AdGrid key={`${show}${campaign}`} ads={ads} account={fb.isSample ? null : (account?.external_account_id ?? null)} /> : <EmptyState title="No ads match">Try another filter or a longer date range.</EmptyState>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Spend and leads" />
        <CardBody>
          <SpendLeadsChart data={groupTrend(fb.trend, fb.span)} />
        </CardBody>
      </Card>

      {fb.breakdown.length > 0 && (
        <>
          <Card>
            <CardHeader title="Where the ads showed" description="Facebook and Instagram placements." />
            <div className="mt-3 pb-1">
              <DataTable
                caption="Results by placement"
                rows={part("placement").slice(0, 8)}
                rowKey={(r) => r.value}
                columns={[
                  { header: "Placement", primary: true, cell: (r) => r.value },
                  { header: "Spend", align: "right", cell: (r) => formatCurrency(r.spend) },
                  { header: "Leads", align: "right", cell: (r) => formatNumber(r.leads) },
                  { header: "Cost per lead", align: "right", cell: (r) => (r.leads > 0 ? formatCurrencyCents(r.spend / r.leads) : "-") },
                ]}
              />
            </div>
          </Card>
          <div className="grid gap-6 lg:grid-cols-3">
            {[["device", "Phones and computers"], ["age", "Age"], ["gender", "Gender"]].map(([d, title]) => (
              <Card key={d}>
                <CardHeader title={title} description="Leads, with cost per lead." />
                <CardBody>
                  <BarList label={`Leads by ${title.toLowerCase()}`} items={part(d).slice(0, 6).map(leadBar)} />
                </CardBody>
              </Card>
            ))}
          </div>
          {range === "ytd" && !fb.isSample && <p className="text-sm text-ink-600">Placement, device, age and gender start 90 days before the account was connected.</p>}
        </>
      )}
      <p className="text-sm text-ink-600">Lead numbers are counted by Facebook with your account&apos;s own attribution setting. The same person can also be counted by Google.</p>
    </>
  );
}

const leadBar = (b: Breakdown) => ({ label: b.value, value: b.leads, display: formatNumber(b.leads), sub: b.leads > 0 ? formatCurrencyCents(b.spend / b.leads) : undefined });
