import { formatCurrency, formatMultiple, formatNumber, pctChange, roas } from "../metrics";
import { analyticsSummary, campaignSummaries, accountSummary, dataThrough } from "../data/compute";
import type { Dataset } from "../data/types";
import type { Finding } from "./types";

const signed = (v: number | null) => (v === null ? "no prior week to compare" : `${v >= 0 ? "up" : "down"} ${Math.abs(Math.round(v * 100))}%`);

/** Plain-language summary of the last 7 days against the 7 before. Needs at least 14 days of data. */
export function weeklyBriefing(ds: Dataset): Finding[] {
  const { current: c, previous: p } = accountSummary(ds, "7d");
  if (!ds.hasAds || !p) return [];
  const lines: string[] = [
    `Ad spend was ${formatCurrency(c.spend)} (${signed(pctChange(c.spend, p.spend))}); clicks ${formatNumber(c.clicks)} (${signed(pctChange(c.clicks, p.clicks))}).`,
    `Attributed revenue was ${formatCurrency(c.revenue)} (${signed(pctChange(c.revenue, p.revenue))}), a return on ad spend of ${formatMultiple(roas(c.revenue, c.spend))} against ${formatMultiple(roas(p.revenue, p.spend))} the week before.`,
  ];
  const movers = campaignSummaries(ds, "7d")
    .filter((s) => s.previous)
    .map((s) => ({ name: s.campaign.name, delta: s.current.revenue - s.previous!.revenue }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  if (movers[0] && Math.abs(movers[0].delta) > 0) lines.push(`Biggest revenue change: ${movers[0].name}, ${movers[0].delta >= 0 ? "up" : "down"} ${formatCurrency(Math.abs(movers[0].delta))}.`);
  if (ds.hasAnalytics) {
    const a = analyticsSummary(ds, "7d");
    if (a.previous) lines.push(`Website sessions were ${formatNumber(a.current.sessions)} (${signed(pctChange(a.current.sessions, a.previous.sessions))}).`);
  }
  return [
    {
      kind: "briefing",
      subject: `Week ending ${dataThrough(ds)}`,
      body: lines.join(" "),
      figures: { spend: Math.round(c.spend), revenue: Math.round(c.revenue), clicks: c.clicks, previousSpend: Math.round(p.spend), previousRevenue: Math.round(p.revenue), range: "7d" },
    },
  ];
}
