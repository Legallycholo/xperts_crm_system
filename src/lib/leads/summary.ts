import { accountSummary, campaignSummaries, dailyTotals, getWindows, isoDay } from "../data/compute";
import type { RangeKey } from "../data/ranges";
import type { Dataset } from "../data/types";
import { safeDiv } from "../metrics";
import { kindLabel } from "./kinds";

export type LeadLine = { source: string; kind: string; label: string; campaign_id: string | null; campaign: string | null; leads: number };
export type LeadDay = { stat_date: string; source: string; leads: number };

const r1 = (n: number) => Math.round(n * 10) / 10;

function group(lines: LeadLine[], key: (l: LeadLine) => string) {
  const m = new Map<string, number>();
  for (const l of lines) m.set(key(l), (m.get(key(l)) ?? 0) + l.leads);
  return [...m].map(([label, leads]) => ({ label, leads: r1(leads) })).sort((a, b) => b.leads - a.leads);
}

/**
 * Google Ads and Google Analytics both record the same website form, so their leads are never added together.
 * Cost per lead uses Google Ads leads only, because that is the money it is compared with.
 */
export function summarizeLeads(now: LeadLine[], before: LeadLine[] | null, spend: number, prevSpend: number | null, campaignSpend: Map<string, { name: string; spend: number }>) {
  const ads = now.filter((l) => l.source === "google_ads");
  const site = now.filter((l) => l.source === "ga4");
  const total = (ls: LeadLine[]) => r1(ls.reduce((s, l) => s + l.leads, 0));
  const prevAds = before?.filter((l) => l.source === "google_ads");
  const adLeads = total(ads);
  const prevAdLeads = prevAds ? total(prevAds) : null;
  const byCampaign = new Map<string, number>();
  for (const l of ads) if (l.campaign_id) byCampaign.set(l.campaign_id, (byCampaign.get(l.campaign_id) ?? 0) + l.leads);
  return {
    adLeads,
    prevAdLeads,
    costPerLead: adLeads > 0 ? safeDiv(spend, adLeads) : null,
    prevCostPerLead: prevAdLeads && prevSpend !== null ? safeDiv(prevSpend, prevAdLeads) : null,
    calls: r1(ads.filter((l) => l.kind === "ad_call" || l.kind === "site_call").reduce((s, l) => s + l.leads, 0)),
    siteLeads: total(site),
    prevSiteLeads: before ? total(before.filter((l) => l.source === "ga4")) : null,
    adTypes: group(ads, (l) => kindLabel(l.kind)),
    siteTypes: group(site, (l) => l.label),
    campaigns: [...campaignSpend]
      .map(([id, c]) => ({ id, name: c.name, spend: c.spend, leads: r1(byCampaign.get(id) ?? 0) }))
      .filter((c) => c.spend > 0 || c.leads > 0)
      .map((c) => ({ ...c, costPerLead: c.leads > 0 ? safeDiv(c.spend, c.leads) : null }))
      // Cheapest leads first; campaigns that spent money without a lead go last, biggest waste at the bottom.
      .sort((a, b) => (a.costPerLead ?? Infinity) - (b.costPerLead ?? Infinity) || a.spend - b.spend),
  };
}
export type LeadSummary = ReturnType<typeof summarizeLeads>;

export function leadDates(ds: Dataset, range: RangeKey) {
  const w = getWindows(ds, range);
  const span = (x: { start: number; end: number }) => ({ start: isoDay(ds, x.start), end: isoDay(ds, x.end - 1) });
  return { current: span(w.current), previous: w.previous ? span(w.previous) : null };
}

export function leadSummaryFor(ds: Dataset, range: RangeKey, now: LeadLine[], before: LeadLine[] | null): LeadSummary {
  const totals = accountSummary(ds, range);
  const spend = new Map(campaignSummaries(ds, range).map((c) => [c.campaign.id, { name: c.campaign.name, spend: c.current.spend }]));
  return summarizeLeads(now, before, totals.current.spend, totals.previous?.spend ?? null, spend);
}

/** Leads per week (or per day for short ranges), so a slow-lead business still shows a readable line. */
export function leadSeries(days: LeadDay[], span: { start: string; end: string }): { label: string; leads: number }[] {
  const ads = days.filter((d) => d.source === "google_ads");
  const source = ads.length ? ads : days;
  const start = Date.parse(`${span.start}T00:00:00Z`);
  const count = Math.round((Date.parse(`${span.end}T00:00:00Z`) - start) / 86_400_000) + 1;
  const step = count > 31 ? 7 : 1;
  const out = Array.from({ length: Math.ceil(count / step) }, (_, i) => ({ label: new Date(start + i * step * 86_400_000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }), leads: 0 }));
  for (const d of source) {
    const i = Math.floor((Date.parse(`${d.stat_date}T00:00:00Z`) - start) / 86_400_000 / step);
    if (out[i]) out[i].leads = r1(out[i].leads + d.leads);
  }
  return out;
}

// ---- Sample ------------------------------------------------------------------

const MIX: [string, string, number][] = [["ad_call", "Calls from ads", 0.45], ["form", "Quote form", 0.35], ["site_call", "Website call", 0.2]];

/** Splits the sample conversions into lead types, so the page has something believable before Google is connected. */
export function sampleLeads(ds: Dataset, range: RangeKey) {
  const lines = (pick: "current" | "previous"): LeadLine[] =>
    campaignSummaries(ds, range).flatMap((c) => {
      const conversions = c[pick]?.conversions ?? 0;
      return MIX.map(([kind, label, share]) => ({ source: "google_ads", kind, label, campaign_id: c.campaign.id, campaign: c.campaign.name, leads: conversions * share }));
    });
  const site = (ls: LeadLine[]) => group(ls.filter((l) => l.kind !== "ad_call"), (l) => l.label).map((g) => ({ source: "ga4", kind: "form", label: g.label, campaign_id: null, campaign: null, leads: g.leads * 1.6 }));
  const now = lines("current");
  const before = getWindows(ds, range).previous ? lines("previous") : null;
  const w = getWindows(ds, range).current;
  const days = dailyTotals(ds).slice(w.start, w.end).map((d) => ({ stat_date: isoDay(ds, d.day), source: "google_ads", leads: d.conversions }));
  return { now: [...now, ...site(now)], before: before && [...before, ...site(before)], days };
}
