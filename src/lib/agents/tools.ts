import { accountSummary, analyticsSummary, campaignSummaries, dataThrough, deviceSplit, landingPages, locationSplit, monthBudgets, monthInfo, sourceBreakdown } from "../data/compute";
import { RANGES, parseRange, type RangeKey } from "../data/ranges";
import type { Dataset } from "../data/types";
import { cpa, cpc, ctr, roas } from "../metrics";
import { adsAnalyst } from "./ads-analyst";
import { anomalyWatcher } from "./anomaly-watcher";
import { budgetAdvisor } from "./budget-advisor";
import { weeklyBriefing } from "./weekly-briefing";

/**
 * The only way an agent (rule-based or Claude) can see data: fixed, read-only functions over the dataset.
 * Nothing here can write, and each result states the range and how fresh the data is.
 */

const r2 = (n: number) => Math.round(n * 100) / 100;
const rangeInput = { type: "object", properties: { range: { type: "string", enum: RANGES.map((r) => r.key), description: "7d, 30d, 90d or ytd (year to date). Defaults to 30d." } } } as const;

export const TOOL_DEFS = [
  { name: "get_account_summary", description: "Totals for ad spend, clicks, impressions, conversions, attributed revenue, return on ad spend and website sessions for a date range, with the previous period when available.", input_schema: rangeInput },
  { name: "get_campaign_performance", description: "Per-campaign spend, clicks, click-through rate, cost per click, conversions, revenue, return on ad spend and cost per conversion for a date range.", input_schema: rangeInput },
  { name: "get_budget_status", description: "This month's budget lines: budget, spent so far, and projected month-end spend.", input_schema: { type: "object", properties: {} } },
  { name: "get_device_and_location", description: "Ad spend, clicks and conversions split by device and by location for a date range.", input_schema: rangeInput },
  { name: "get_traffic", description: "Google Analytics traffic sources and landing pages (sessions, conversions) for a date range.", input_schema: rangeInput },
  { name: "get_agent_findings", description: "What the rule-based agents currently conclude: budget moves, wasteful spend, unusual changes and the weekly briefing.", input_schema: rangeInput },
] as const;

export type ToolName = (typeof TOOL_DEFS)[number]["name"];

export function isToolName(v: string): v is ToolName {
  return TOOL_DEFS.some((t) => t.name === v);
}

export function runTool(name: ToolName, input: unknown, ds: Dataset): Record<string, unknown> {
  const range: RangeKey = parseRange(typeof input === "object" && input !== null ? ((input as { range?: string }).range ?? undefined) : undefined);
  const meta = { range, rangeLabel: RANGES.find((r) => r.key === range)!.longLabel, dataThrough: dataThrough(ds), isSampleData: ds.isSample };

  switch (name) {
    case "get_account_summary": {
      const { current: c, previous: p } = accountSummary(ds, range);
      const a = analyticsSummary(ds, range);
      const shape = (t: typeof c) => ({ spend: r2(t.spend), clicks: t.clicks, impressions: t.impressions, conversions: r2(t.conversions), revenue: r2(t.revenue), returnOnAdSpend: r2(roas(t.revenue, t.spend)), costPerConversion: r2(cpa(t.spend, t.conversions)) });
      return { ...meta, current: shape(c), previous: p ? shape(p) : null, websiteSessions: ds.hasAnalytics ? a.current.sessions : null, adDataAvailable: ds.hasAds };
    }
    case "get_campaign_performance":
      return {
        ...meta,
        campaigns: campaignSummaries(ds, range).map(({ campaign, current: c }) => ({
          name: campaign.name,
          type: campaign.type,
          spend: r2(c.spend),
          clicks: c.clicks,
          clickThroughRate: r2(ctr(c.clicks, c.impressions)),
          costPerClick: r2(cpc(c.spend, c.clicks)),
          conversions: r2(c.conversions),
          revenue: r2(c.revenue),
          returnOnAdSpend: r2(roas(c.revenue, c.spend)),
          costPerConversion: r2(cpa(c.spend, c.conversions)),
        })),
      };
    case "get_budget_status": {
      const m = monthInfo(ds);
      return { ...meta, month: m.label, dayOfMonth: m.daysElapsed, daysInMonth: m.daysInMonth, lines: monthBudgets(ds).map((b) => ({ name: b.label, budget: r2(b.budget), spent: r2(b.spent), projectedMonthEnd: r2(b.projected), overPace: b.projected > b.budget })) };
    }
    case "get_device_and_location":
      return { ...meta, devices: deviceSplit(ds, range).map(rowOut), locations: locationSplit(ds, range).map(rowOut) };
    case "get_traffic":
      return { ...meta, sources: sourceBreakdown(ds, range), landingPages: landingPages(ds, range) };
    case "get_agent_findings":
      return { ...meta, budgetAdvisor: budgetAdvisor(ds, range), adsAnalyst: adsAnalyst(ds, range), anomalies: anomalyWatcher(ds).map((a) => ({ severity: a.severity, title: a.title, body: a.body })), weeklyBriefing: weeklyBriefing(ds) };
  }
}

const rowOut = (r: { label: string; spend: number; clicks: number; conversions: number }) => ({ name: r.label, spend: r2(r.spend), clicks: r.clicks, conversions: r2(r.conversions), costPerConversion: r2(cpa(r.spend, r.conversions)) });
