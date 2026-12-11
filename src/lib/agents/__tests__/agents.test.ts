import { describe, expect, it } from "vitest";
import { sampleDataset } from "../../data/sample";
import type { Dataset, DayRow } from "../../data/types";
import { adsAnalyst } from "../ads-analyst";
import { anomalyWatcher } from "../anomaly-watcher";
import { budgetAdvisor } from "../budget-advisor";
import { weeklyBriefing } from "../weekly-briefing";

/** A real (non-sample) dataset built from per-campaign daily functions: the "evaluation scenarios" for the agents. */
function scenario(days: number, campaigns: Record<string, (day: number) => Omit<DayRow, "day" | "impressions">>, budgets: { id: string; campaignId: string; label: string; amount: number }[] = []): Dataset {
  const rowsByCampaign: Record<string, DayRow[]> = {};
  for (const [id, fn] of Object.entries(campaigns)) rowsByCampaign[id] = Array.from({ length: days }, (_, day) => ({ day, impressions: 0, ...fn(day) }));
  const zeros = new Array<number>(days).fill(0);
  return {
    isSample: false,
    startDate: "2026-11-01",
    totalDays: days,
    campaigns: Object.keys(campaigns).map((id) => ({ id, name: id, type: "Search" })),
    rowsByCampaign,
    analytics: { sessions: zeros, users: zeros, engaged: zeros, conversions: zeros },
    sourceRows: [],
    pageRows: [],
    deviceRows: [],
    locationRows: [],
    budgets,
    monthExpenses: [],
    hasAds: true,
    hasAnalytics: false,
  };
}

const steady = (spend: number, revenue: number, conversions = 4) => () => ({ spend, clicks: Math.round(spend), conversions, revenue });

describe("Budget Advisor", () => {
  const ds = scenario(40, { winner: steady(100, 500), loser: steady(100, 40), middling: steady(100, 150) });
  it("recommends more for the best return and less for the worst", () => {
    const out = budgetAdvisor(ds, "30d");
    expect(out.find((f) => f.subject === "winner")?.kind).toBe("increase");
    expect(out.find((f) => f.subject === "loser")?.kind).toBe("reduce");
  });
  it("cites its figures and the range", () => {
    const f = budgetAdvisor(ds, "30d")[0];
    expect(f.figures).toMatchObject({ range: "30d" });
    expect(f.figures.roas).toBeTypeOf("number");
    expect(f.body).toContain("last 30 days");
  });
  it("warns when a winning campaign is about to hit its cap", () => {
    // Day 40 of a Nov 1 start is Dec 10: 10 days into the month at $100/day = $1,000 spent, on pace for $3,100.
    const capped = scenario(40, { winner: steady(100, 500), loser: steady(100, 40) }, [{ id: "b1", campaignId: "winner", label: "winner", amount: 1500 }]);
    expect(budgetAdvisor(capped, "30d").find((f) => f.subject === "winner")?.body).toContain("raise the cap");
  });
});

describe("Ads Analyst", () => {
  it("flags a campaign that spends with no conversions", () => {
    const ds = scenario(40, { good: steady(100, 400), dead: () => ({ spend: 60, clicks: 80, conversions: 0, revenue: 0 }) });
    const out = adsAnalyst(ds, "30d");
    expect(out[0].subject).toContain("dead");
    expect(out[0].subject).toContain("no conversions");
  });
  it("stays quiet when everything performs similarly", () => {
    expect(adsAnalyst(scenario(40, { a: steady(100, 400), b: steady(100, 380) }), "30d")).toEqual([]);
  });
});

describe("Anomaly Watcher", () => {
  it("flags a spend collapse in the last 3 days", () => {
    const ds = scenario(30, { a: (d) => ({ spend: d >= 27 ? 10 : 200, clicks: 100, conversions: 5, revenue: 600 }) });
    const alerts = anomalyWatcher(ds);
    const spend = alerts.find((a) => a.metric === "spend");
    expect(spend?.title).toContain("dropped");
    expect(spend?.severity).toBe("critical");
  });
  it("flags an overnight stop", () => {
    const ds = scenario(30, { a: (d) => ({ spend: d === 29 ? 0 : 200, clicks: 100, conversions: 5, revenue: 600 }) });
    expect(anomalyWatcher(ds).some((a) => a.dedupeKey.startsWith("spend:stopped"))).toBe(true);
  });
  it("ignores normal variation and tiny volumes, and is stable across reruns", () => {
    const calm = scenario(30, { a: (d) => ({ spend: 200 + (d % 3) * 5, clicks: 100, conversions: 5, revenue: 600 }) });
    expect(anomalyWatcher(calm)).toEqual([]);
    const tiny = scenario(30, { a: (d) => ({ spend: d >= 27 ? 0.1 : 1, clicks: 1, conversions: 0, revenue: 0 }) });
    expect(anomalyWatcher(tiny)).toEqual([]);
    const drop = scenario(30, { a: (d) => ({ spend: d >= 27 ? 10 : 200, clicks: 100, conversions: 5, revenue: 600 }) });
    expect(anomalyWatcher(drop)).toEqual(anomalyWatcher(drop));
  });
  it("never alerts on sample data", () => {
    expect(anomalyWatcher(sampleDataset())).toEqual([]);
  });
});

describe("Weekly Briefing", () => {
  it("compares this week with last week and quotes the numbers", () => {
    const ds = scenario(30, { a: (d) => ({ spend: 100, clicks: 100, conversions: 5, revenue: d >= 23 ? 600 : 300 }) });
    const [b] = weeklyBriefing(ds);
    expect(b.kind).toBe("briefing");
    expect(b.body).toContain("up 100%");
    expect(b.figures).toMatchObject({ revenue: 4200, previousRevenue: 2100 });
  });
  it("says nothing without a prior week", () => {
    expect(weeklyBriefing(scenario(10, { a: steady(100, 300) }))).toEqual([]);
  });
});
