import { BarList } from "@/components/charts/bar-list";
import { LeadsChart } from "@/components/charts/leads-chart";
import { EditConversionButton } from "@/components/leads/lead-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { KpiCard } from "@/components/ui/kpi-card";
import type { AppSession } from "@/lib/auth/session";
import type { RangeKey } from "@/lib/data/ranges";
import type { Dataset } from "@/lib/data/types";
import { kindLabel } from "@/lib/leads/kinds";
import { leadDates, leadSeries, leadSummaryFor, sampleLeads, type LeadLine } from "@/lib/leads/summary";
import { formatCurrency, formatCurrencyCents, formatNumber, pctChange } from "@/lib/metrics";
import { createClient } from "@/lib/supabase/server";

type Supa = Awaited<ReturnType<typeof createClient>>;

async function readLines(supabase: Supa, companyId: string, span: { start: string; end: string } | null): Promise<LeadLine[] | null> {
  if (!span) return null;
  const { data, error } = await supabase.rpc("lead_totals", { p_company: companyId, p_from: span.start, p_to: span.end });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...r, leads: Number(r.leads) }));
}

export async function LeadsView({ ds, range, session }: { ds: Dataset; range: RangeKey; session: AppSession }) {
  const dates = leadDates(ds, range);
  const supabase = await createClient();
  const { data: actions } = await supabase.from("conversion_actions").select("id, source, name, label, kind, counts_as_lead, confirmed").eq("company_id", session.companyId).order("counts_as_lead", { ascending: false }).order("label").limit(200);

  const read = async () => {
    const [now, before, trend] = await Promise.all([
      readLines(supabase, session.companyId, dates.current),
      readLines(supabase, session.companyId, dates.previous),
      supabase.rpc("lead_trend", { p_company: session.companyId, p_from: dates.current.start, p_to: dates.current.end }),
    ]);
    return { now: now ?? [], before, days: (trend.data ?? []).map((d) => ({ ...d, leads: Number(d.leads) })) };
  };
  const { now, before, days } = ds.isSample ? sampleLeads(ds, range) : await read();
  const s = leadSummaryFor(ds, range, now, before);
  const list = actions ?? [];
  const unchecked = list.filter((a) => !a.confirmed).length;

  return (
    <>
      <section aria-label="Lead key numbers" tabIndex={0} className="kpi-row grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Leads from Google Ads" value={formatNumber(s.adLeads)} delta={pctChange(s.adLeads, s.prevAdLeads)} />
        <KpiCard label="Cost per lead" value={s.costPerLead === null ? "-" : formatCurrencyCents(s.costPerLead)} delta={s.costPerLead === null ? null : pctChange(s.costPerLead, s.prevCostPerLead)} lowerIsBetter hint="Google Ads spend divided by its leads" />
        <KpiCard label="Calls" value={formatNumber(s.calls)} delta={null} hint="From ads and from the website after an ad" />
        <KpiCard label="Website leads, all traffic" value={formatNumber(s.siteLeads)} delta={pctChange(s.siteLeads, s.prevSiteLeads)} hint="From Google Analytics" />
      </section>

      {!ds.isSample && list.length === 0 && (
        <Card>
          <CardHeader title="No lead tracking found yet" description="Leads show up after the next Google sync, once these are set up in your Google accounts." />
          <CardBody>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-600">
              <li>Calls from ads: in Google Ads, open Goals, then Conversions, and add Phone calls.</li>
              <li>Calls from the website: track taps on your phone number as a conversion.</li>
              <li>Website form: track the sent form as a conversion, and mark generate_lead as a key event in Google Analytics.</li>
            </ul>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Leads over time" description={s.adLeads > 0 ? "Leads from Google Ads." : "Leads from the website."} />
        <CardBody>
          <LeadsChart data={leadSeries(days, dates.current)} />
        </CardBody>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Google Ads leads by type" />
          <CardBody>
            {s.adTypes.length ? <BarList label="Google Ads leads by type" items={s.adTypes.map((t) => ({ label: t.label, value: t.leads, display: formatNumber(t.leads) }))} /> : <p className="text-sm text-ink-600">No leads in this period.</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Website leads by type" description="Everyone on the website, not only ad clicks. Do not add this to Google Ads leads: the same form can be in both." />
          <CardBody>
            {s.siteTypes.length ? <BarList label="Website leads by type" items={s.siteTypes.map((t) => ({ label: t.label, value: t.leads, display: formatNumber(t.leads) }))} /> : <p className="text-sm text-ink-600">No leads in this period.</p>}
          </CardBody>
        </Card>
      </div>

      {s.campaigns.length > 0 && (
        <Card>
          <CardHeader title="Cost per lead by campaign" description="Cheapest leads first." />
          <div className="mt-3 pb-1">
            <DataTable
              caption="Cost per lead by campaign"
              rows={s.campaigns}
              rowKey={(r) => r.id}
              columns={[
                { header: "Campaign", primary: true, cell: (r) => r.name },
                { header: "Leads", align: "right", cell: (r) => formatNumber(r.leads) },
                { header: "Spend", align: "right", cell: (r) => formatCurrency(r.spend) },
                { header: "Cost per lead", align: "right", cell: (r) => (r.costPerLead === null ? <Badge tone="bad">No leads</Badge> : formatCurrencyCents(r.costPerLead)) },
              ]}
            />
          </div>
        </Card>
      )}

      {list.length > 0 && (
        <Card>
          <CardHeader title="What counts as a lead" description={unchecked > 0 ? `${unchecked} still use our guess. An Owner can check them once.` : "Checked by an Owner."} />
          <div className="mt-3 pb-1">
            <DataTable
              caption="What counts as a lead"
              rows={list}
              rowKey={(r) => r.id}
              columns={[
                { header: "Conversion", primary: true, cell: (r) => r.label },
                { header: "From", cell: (r) => (r.source === "ga4" ? "Google Analytics" : r.source === "google_ads" ? "Google Ads" : "Facebook") },
                { header: "Type", cell: (r) => kindLabel(r.kind) },
                { header: "Lead?", cell: (r) => <Badge tone={r.counts_as_lead ? "good" : "neutral"}>{r.counts_as_lead ? "Counts" : "Not counted"}</Badge> },
                { header: "", align: "right", cell: (r) => session.role === "owner" && <EditConversionButton action={r} /> },
              ]}
            />
          </div>
        </Card>
      )}
    </>
  );
}
