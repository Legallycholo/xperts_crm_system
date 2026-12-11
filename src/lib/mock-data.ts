import { sumTotals, type Totals } from "./metrics";

/**
 * Deterministic SAMPLE data used until the Google Ads / GA4 / finance
 * connectors are wired up (Phase 2). Nothing here is real company data.
 */

export type RangeKey = "7d" | "30d" | "90d" | "ytd";

export const RANGES: { key: RangeKey; label: string; longLabel: string }[] = [
  { key: "7d", label: "7D", longLabel: "Last 7 days" },
  { key: "30d", label: "30D", longLabel: "Last 30 days" },
  { key: "90d", label: "90D", longLabel: "Last 90 days" },
  { key: "ytd", label: "YTD", longLabel: "Year to date" },
];

export function parseRange(value: string | undefined): RangeKey {
  return RANGES.some((r) => r.key === value) ? (value as RangeKey) : "30d";
}

const START = Date.UTC(2026, 0, 1);
export const TOTAL_DAYS = 344; // Jan 1 - Dec 10, 2026
export const DATA_THROUGH = "Dec 10, 2026";
const DAY_MS = 86_400_000;

export function dayDate(index: number): Date {
  return new Date(START + index * DAY_MS);
}

export function dayLabel(index: number): string {
  return dayDate(index).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export type CampaignType = "Search" | "Performance Max" | "Shopping" | "Display" | "YouTube";

export type Campaign = {
  id: string;
  name: string;
  type: CampaignType;
  baseSpend: number;
  cpc: number;
  ctr: number;
  cvr: number;
  aov: number;
  monthlyBudget: number;
  seed: number;
};

export const CAMPAIGNS: Campaign[] = [
  { id: "brand", name: "Brand Search", type: "Search", baseSpend: 180, cpc: 1.1, ctr: 0.12, cvr: 0.09, aov: 120, monthlyBudget: 6000, seed: 1 },
  { id: "core", name: "Search - Core Services", type: "Search", baseSpend: 420, cpc: 3.4, ctr: 0.045, cvr: 0.045, aov: 260, monthlyBudget: 13500, seed: 2 },
  { id: "pmax", name: "Performance Max - All", type: "Performance Max", baseSpend: 380, cpc: 1.9, ctr: 0.02, cvr: 0.03, aov: 210, monthlyBudget: 12000, seed: 3 },
  { id: "shop", name: "Shopping - Best Sellers", type: "Shopping", baseSpend: 260, cpc: 0.9, ctr: 0.018, cvr: 0.028, aov: 95, monthlyBudget: 10000, seed: 4 },
  { id: "remarket", name: "Display - Remarketing", type: "Display", baseSpend: 120, cpc: 0.55, ctr: 0.006, cvr: 0.02, aov: 150, monthlyBudget: 4800, seed: 5 },
  { id: "prospect", name: "Display - Prospecting", type: "Display", baseSpend: 200, cpc: 0.7, ctr: 0.004, cvr: 0.004, aov: 150, monthlyBudget: 6000, seed: 6 },
  { id: "video", name: "YouTube - Awareness", type: "YouTube", baseSpend: 240, cpc: 0.35, ctr: 0.008, cvr: 0.002, aov: 160, monthlyBudget: 8000, seed: 7 },
  { id: "compete", name: "Search - Competitors", type: "Search", baseSpend: 150, cpc: 5.2, ctr: 0.03, cvr: 0.03, aov: 240, monthlyBudget: 4800, seed: 8 },
];

export type DayRow = Totals & { day: number };

function buildRows(c: Campaign): DayRow[] {
  const rows: DayRow[] = [];
  for (let i = 0; i < TOTAL_DAYS; i++) {
    const weekday = dayDate(i).getUTCDay();
    const weekend = weekday === 0 || weekday === 6 ? 0.82 : 1;
    const trend = 1 + (i / TOTAL_DAYS) * 0.18;
    const wave = 1 + 0.15 * Math.sin(i / 4 + c.seed) + 0.06 * Math.sin(i / 1.7 + c.seed * 2);
    const spend = c.baseSpend * wave * weekend * trend;
    const clicks = (spend / c.cpc) * (1 + 0.05 * Math.sin(i * 1.3 + c.seed));
    const impressions = clicks / c.ctr;
    const conversions = clicks * c.cvr * (1 + 0.1 * Math.cos(i * 0.9 + c.seed));
    const revenue = conversions * c.aov * (1 + 0.04 * Math.sin(i * 0.5 + c.seed));
    rows.push({
      day: i,
      spend: Math.round(spend * 100) / 100,
      clicks: Math.round(clicks),
      impressions: Math.round(impressions),
      conversions: Math.round(conversions * 10) / 10,
      revenue: Math.round(revenue * 100) / 100,
    });
  }
  return rows;
}

const rowsByCampaign: Record<string, DayRow[]> = Object.fromEntries(CAMPAIGNS.map((c) => [c.id, buildRows(c)]));

const dailyTotals: DayRow[] = Array.from({ length: TOTAL_DAYS }, (_, i) => ({
  day: i,
  ...sumTotals(CAMPAIGNS.map((c) => rowsByCampaign[c.id][i])),
}));

export type Window = { start: number; end: number };

export function getWindows(range: RangeKey): { current: Window; previous: Window | null } {
  const length = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : TOTAL_DAYS;
  const current = { start: TOTAL_DAYS - length, end: TOTAL_DAYS };
  const prevStart = current.start - length;
  return { current, previous: range === "ytd" || prevStart < 0 ? null : { start: prevStart, end: current.start } };
}

function totalsFor(rows: DayRow[], w: Window): Totals {
  return sumTotals(rows.slice(w.start, w.end));
}

export function accountSummary(range: RangeKey) {
  const { current, previous } = getWindows(range);
  return {
    current: totalsFor(dailyTotals, current),
    previous: previous ? totalsFor(dailyTotals, previous) : null,
    window: current,
  };
}

export type CampaignSummary = { campaign: Campaign; current: Totals; previous: Totals | null };

export function campaignSummaries(range: RangeKey): CampaignSummary[] {
  const { current, previous } = getWindows(range);
  return CAMPAIGNS.map((campaign) => ({
    campaign,
    current: totalsFor(rowsByCampaign[campaign.id], current),
    previous: previous ? totalsFor(rowsByCampaign[campaign.id], previous) : null,
  }));
}

export type SeriesPoint = { label: string; spend: number; revenue: number; clicks: number; sessions: number };

export function dailySeries(range: RangeKey): SeriesPoint[] {
  const { current } = getWindows(range);
  const bucket = range === "90d" ? 3 : range === "ytd" ? 7 : 1;
  const points: SeriesPoint[] = [];
  for (let start = current.start; start < current.end; start += bucket) {
    const end = Math.min(start + bucket, current.end);
    const t = totalsFor(dailyTotals, { start, end });
    let sessions = 0;
    for (let d = start; d < end; d++) sessions += sessionsForDay(d);
    points.push({
      label: dayLabel(start),
      spend: Math.round(t.spend),
      revenue: Math.round(t.revenue),
      clicks: t.clicks,
      sessions,
    });
  }
  return points;
}

function sessionsForDay(day: number): number {
  const paid = dailyTotals[day].clicks * 0.96;
  const weekday = dayDate(day).getUTCDay();
  const organic = (weekday === 0 || weekday === 6 ? 330 : 440) * (1 + 0.12 * Math.sin(day / 5)) * (1 + (day / TOTAL_DAYS) * 0.25);
  const other = organic * 1.15;
  return Math.round(paid + organic + other);
}

export function analyticsSummary(range: RangeKey) {
  const { current, previous } = getWindows(range);
  const sum = (w: Window) => {
    let sessions = 0;
    for (let d = w.start; d < w.end; d++) sessions += sessionsForDay(d);
    const ads = totalsFor(dailyTotals, w);
    return {
      sessions,
      users: Math.round(sessions * 0.74),
      conversions: Math.round(ads.conversions * 1.55),
      paidSessions: Math.round(ads.clicks * 0.96),
    };
  };
  return { current: sum(current), previous: previous ? sum(previous) : null };
}

export type BreakdownRow = { label: string; sessions: number; conversions: number; share: number };

export function sourceBreakdown(range: RangeKey): BreakdownRow[] {
  const a = analyticsSummary(range).current;
  const nonPaid = a.sessions - a.paidSessions;
  const parts: [string, number, number][] = [
    ["google / cpc", a.paidSessions, 0.034],
    ["google / organic", nonPaid * 0.46, 0.021],
    ["(direct) / (none)", nonPaid * 0.3, 0.027],
    ["newsletter / email", nonPaid * 0.14, 0.046],
    ["partner-site / referral", nonPaid * 0.1, 0.018],
  ];
  return parts.map(([label, sessions, rate]) => ({
    label,
    sessions: Math.round(sessions),
    conversions: Math.round(sessions * rate),
    share: sessions / a.sessions,
  }));
}

export function landingPages(range: RangeKey): BreakdownRow[] {
  const a = analyticsSummary(range).current;
  const parts: [string, number, number][] = [
    ["/", 0.31, 0.022],
    ["/services/core", 0.19, 0.041],
    ["/pricing", 0.14, 0.036],
    ["/shop/best-sellers", 0.13, 0.029],
    ["/blog/buyers-guide", 0.1, 0.012],
    ["/contact", 0.07, 0.058],
  ];
  return parts.map(([label, share, rate]) => ({
    label,
    sessions: Math.round(a.sessions * share),
    conversions: Math.round(a.sessions * share * rate),
    share,
  }));
}

export function conversionFunnel(range: RangeKey) {
  const a = analyticsSummary(range).current;
  const steps = [
    { label: "Sessions", value: a.sessions },
    { label: "Viewed a product or service", value: Math.round(a.sessions * 0.58) },
    { label: "Started checkout or inquiry", value: Math.round(a.sessions * 0.12) },
    { label: "Converted", value: a.conversions },
  ];
  return steps;
}

export type SplitRow = { label: string; spend: number; clicks: number; conversions: number };

export function deviceSplit(range: RangeKey): SplitRow[] {
  const t = accountSummary(range).current;
  const parts: [string, number, number, number][] = [
    ["Mobile", 0.46, 0.61, 0.5],
    ["Desktop", 0.46, 0.33, 0.45],
    ["Tablet", 0.08, 0.06, 0.05],
  ];
  return parts.map(([label, spendShare, clickShare, convShare]) => ({
    label,
    spend: t.spend * spendShare,
    clicks: Math.round(t.clicks * clickShare),
    conversions: t.conversions * convShare,
  }));
}

export function locationSplit(range: RangeKey): SplitRow[] {
  const t = accountSummary(range).current;
  const parts: [string, number, number, number][] = [
    ["California", 0.22, 0.2, 0.24],
    ["Texas", 0.16, 0.17, 0.15],
    ["New York", 0.14, 0.12, 0.17],
    ["Florida", 0.12, 0.13, 0.1],
    ["Illinois", 0.07, 0.07, 0.07],
    ["Other states", 0.29, 0.31, 0.27],
  ];
  return parts.map(([label, spendShare, clickShare, convShare]) => ({
    label,
    spend: t.spend * spendShare,
    clicks: Math.round(t.clicks * clickShare),
    conversions: t.conversions * convShare,
  }));
}

// ---- Money ----------------------------------------------------------------

export const MONTH = { label: "December 2026", daysElapsed: 10, daysInMonth: 31 };

export type BudgetRow = {
  campaign: Campaign;
  budget: number;
  spent: number;
  projected: number;
};

export function monthBudgets(): BudgetRow[] {
  const start = TOTAL_DAYS - MONTH.daysElapsed;
  return CAMPAIGNS.map((campaign) => {
    const spent = totalsFor(rowsByCampaign[campaign.id], { start, end: TOTAL_DAYS }).spend;
    return {
      campaign,
      budget: campaign.monthlyBudget,
      spent,
      projected: (spent / MONTH.daysElapsed) * MONTH.daysInMonth,
    };
  });
}

export const OTHER_EXPENSES = [
  { category: "Agency retainer", vendor: "Northlight Media (sample)", monthly: 4500 },
  { category: "Creative and content", vendor: "Freelance pool (sample)", monthly: 2100 },
  { category: "Analytics and marketing tools", vendor: "Various SaaS (sample)", monthly: 840 },
  { category: "Landing page testing", vendor: "Experiment tools (sample)", monthly: 600 },
];

// ---- CRM ------------------------------------------------------------------

export type Stage = "Lead" | "Qualified" | "Customer" | "At risk";

export type Contact = {
  id: string;
  name: string;
  email: string;
  source: string;
  stage: Stage;
  value: number;
  lastActivity: string;
};

export const CONTACTS: Contact[] = [
  { id: "c1", name: "Avery Morgan", email: "avery.morgan@example.com", source: "google / cpc", stage: "Customer", value: 1840, lastActivity: "Dec 9" },
  { id: "c2", name: "Jordan Lee", email: "jordan.lee@example.com", source: "google / organic", stage: "Qualified", value: 620, lastActivity: "Dec 9" },
  { id: "c3", name: "Priya Nair", email: "priya.nair@example.com", source: "google / cpc", stage: "Lead", value: 0, lastActivity: "Dec 8" },
  { id: "c4", name: "Marcus Webb", email: "marcus.webb@example.com", source: "newsletter / email", stage: "Customer", value: 2300, lastActivity: "Dec 7" },
  { id: "c5", name: "Sofia Alvarez", email: "sofia.alvarez@example.com", source: "google / cpc", stage: "At risk", value: 960, lastActivity: "Oct 28" },
  { id: "c6", name: "Daniel Okafor", email: "daniel.okafor@example.com", source: "(direct) / (none)", stage: "Qualified", value: 450, lastActivity: "Dec 6" },
  { id: "c7", name: "Hannah Brooks", email: "hannah.brooks@example.com", source: "google / cpc", stage: "Lead", value: 0, lastActivity: "Dec 6" },
  { id: "c8", name: "Ethan Park", email: "ethan.park@example.com", source: "partner-site / referral", stage: "Customer", value: 3120, lastActivity: "Dec 4" },
  { id: "c9", name: "Lena Fischer", email: "lena.fischer@example.com", source: "google / organic", stage: "At risk", value: 780, lastActivity: "Nov 2" },
  { id: "c10", name: "Omar Haddad", email: "omar.haddad@example.com", source: "google / cpc", stage: "Qualified", value: 540, lastActivity: "Dec 3" },
];

export const SEGMENTS = [
  { name: "Clicked an ad, no purchase in 30 days", rule: "Source = google / cpc AND no order in 30 days", count: 1284 },
  { name: "High-value customers", rule: "Lifetime value above $2,000", count: 214 },
  { name: "At risk", rule: "Customer with no activity in 45+ days", count: 368 },
  { name: "Newsletter engaged, not yet customers", rule: "Opened 3+ emails AND stage = Lead", count: 539 },
];

// ---- AI agents (preview) ----------------------------------------------------

export const AGENTS = [
  { id: "budget", name: "Budget Advisor", job: "Compares cost per result across campaigns and recommends where to move spend.", output: "Ranked increase / hold / cut list with reasons" },
  { id: "ads", name: "Ads Analyst", job: "Finds wasteful campaigns, high-CPC outliers and weak devices or locations.", output: "Prioritized findings linked to the underlying rows" },
  { id: "anomaly", name: "Anomaly Watcher", job: "Checks every sync for sudden drops or spikes in spend, clicks, conversions or revenue.", output: "In-app alerts" },
  { id: "brief", name: "Weekly Briefing", job: "Summarizes what changed this week and why, in plain language.", output: "Short report on Home and by email" },
  { id: "segmenter", name: "CRM Segmenter", job: "Suggests customer segments such as high-value, at-risk or ad-engaged but not converted.", output: "One-click Create segment" },
];

export const INTEGRATIONS = [
  { id: "ga4", name: "Google Analytics 4", detail: "Traffic, sources, landing pages and conversions", scope: "Read-only" },
  { id: "gads", name: "Google Ads", detail: "Spend, clicks, campaigns, keywords, devices and locations", scope: "Read-only" },
  { id: "finance", name: "Finance import", detail: "Budgets, expenses and revenue from CSV or Google Sheets", scope: "Upload / read-only" },
];
