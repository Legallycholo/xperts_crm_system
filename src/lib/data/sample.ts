import { sumTotals } from "../metrics";
import type { BudgetLine, Campaign, Dataset, DayRow, ExpenseLine, LabelDay, SplitDay } from "./types";

/**
 * Deterministic SAMPLE data shown until a company connects Google Ads / Google Analytics
 * or imports its own files. Nothing here is real company data.
 */

export const SAMPLE_START = "2026-01-01";
export const SAMPLE_DAYS = 344; // Jan 1 - Dec 10, 2026
const START = Date.UTC(2026, 0, 1);
const DAY_MS = 86_400_000;

type Spec = Campaign & { baseSpend: number; cpc: number; ctr: number; cvr: number; aov: number; monthlyBudget: number; seed: number };

const SPECS: Spec[] = [
  { id: "brand", name: "Brand Search", type: "Search", baseSpend: 180, cpc: 1.1, ctr: 0.12, cvr: 0.09, aov: 120, monthlyBudget: 6000, seed: 1 },
  { id: "core", name: "Search - Core Services", type: "Search", baseSpend: 420, cpc: 3.4, ctr: 0.045, cvr: 0.045, aov: 260, monthlyBudget: 13500, seed: 2 },
  { id: "pmax", name: "Performance Max - All", type: "Performance Max", baseSpend: 380, cpc: 1.9, ctr: 0.02, cvr: 0.03, aov: 210, monthlyBudget: 12000, seed: 3 },
  { id: "shop", name: "Shopping - Best Sellers", type: "Shopping", baseSpend: 260, cpc: 0.9, ctr: 0.018, cvr: 0.028, aov: 95, monthlyBudget: 10000, seed: 4 },
  { id: "remarket", name: "Display - Remarketing", type: "Display", baseSpend: 120, cpc: 0.55, ctr: 0.006, cvr: 0.02, aov: 150, monthlyBudget: 4800, seed: 5 },
  { id: "prospect", name: "Display - Prospecting", type: "Display", baseSpend: 200, cpc: 0.7, ctr: 0.004, cvr: 0.004, aov: 150, monthlyBudget: 6000, seed: 6 },
  { id: "video", name: "YouTube - Awareness", type: "YouTube", baseSpend: 240, cpc: 0.35, ctr: 0.008, cvr: 0.002, aov: 160, monthlyBudget: 8000, seed: 7 },
  { id: "compete", name: "Search - Competitors", type: "Search", baseSpend: 150, cpc: 5.2, ctr: 0.03, cvr: 0.03, aov: 240, monthlyBudget: 4800, seed: 8 },
];

function weekday(i: number): number {
  return new Date(START + i * DAY_MS).getUTCDay();
}

function buildRows(c: Spec): DayRow[] {
  const rows: DayRow[] = [];
  for (let i = 0; i < SAMPLE_DAYS; i++) {
    const wd = weekday(i);
    const weekend = wd === 0 || wd === 6 ? 0.82 : 1;
    const trend = 1 + (i / SAMPLE_DAYS) * 0.18;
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

const SOURCES: [string, number, number][] = [
  ["google / organic", 0.46, 0.021],
  ["(direct) / (none)", 0.3, 0.027],
  ["newsletter / email", 0.14, 0.046],
  ["partner-site / referral", 0.1, 0.018],
];
const PAGES: [string, number, number][] = [
  ["/", 0.31, 0.022],
  ["/services/core", 0.19, 0.041],
  ["/pricing", 0.14, 0.036],
  ["/shop/best-sellers", 0.13, 0.029],
  ["/blog/buyers-guide", 0.1, 0.012],
  ["/contact", 0.07, 0.058],
];
const DEVICES: [string, number, number, number][] = [
  ["Mobile", 0.46, 0.61, 0.5],
  ["Desktop", 0.46, 0.33, 0.45],
  ["Tablet", 0.08, 0.06, 0.05],
];
const LOCATIONS: [string, number, number, number][] = [
  ["California", 0.22, 0.2, 0.24],
  ["Texas", 0.16, 0.17, 0.15],
  ["New York", 0.14, 0.12, 0.17],
  ["Florida", 0.12, 0.13, 0.1],
  ["Illinois", 0.07, 0.07, 0.07],
  ["Other states", 0.29, 0.31, 0.27],
];

let cached: Dataset | null = null;

export function sampleDataset(): Dataset {
  if (cached) return cached;
  const rowsByCampaign: Record<string, DayRow[]> = Object.fromEntries(SPECS.map((c) => [c.id, buildRows(c)]));
  const totals: DayRow[] = Array.from({ length: SAMPLE_DAYS }, (_, i) => ({ day: i, ...sumTotals(SPECS.map((c) => rowsByCampaign[c.id][i])) }));

  const sessions: number[] = [];
  const users: number[] = [];
  const engaged: number[] = [];
  const conversions: number[] = [];
  const sourceRows: LabelDay[] = [];
  const pageRows: LabelDay[] = [];
  const deviceRows: SplitDay[] = [];
  const locationRows: SplitDay[] = [];

  for (let d = 0; d < SAMPLE_DAYS; d++) {
    const paid = totals[d].clicks * 0.96;
    const wd = weekday(d);
    const organic = (wd === 0 || wd === 6 ? 330 : 440) * (1 + 0.12 * Math.sin(d / 5)) * (1 + (d / SAMPLE_DAYS) * 0.25);
    const total = Math.round(paid + organic + organic * 1.15);
    const nonPaid = total - paid;
    let conv = paid * 0.034;
    sourceRows.push({ day: d, label: "google / cpc", sessions: paid, conversions: paid * 0.034 });
    for (const [label, share, rate] of SOURCES) {
      sourceRows.push({ day: d, label, sessions: nonPaid * share, conversions: nonPaid * share * rate });
      conv += nonPaid * share * rate;
    }
    for (const [label, share, rate] of PAGES) pageRows.push({ day: d, label, sessions: total * share, conversions: total * share * rate });
    for (const [label, spendShare, clickShare, convShare] of DEVICES)
      deviceRows.push({ day: d, label, spend: totals[d].spend * spendShare, clicks: totals[d].clicks * clickShare, conversions: totals[d].conversions * convShare });
    for (const [label, spendShare, clickShare, convShare] of LOCATIONS)
      locationRows.push({ day: d, label, spend: totals[d].spend * spendShare, clicks: totals[d].clicks * clickShare, conversions: totals[d].conversions * convShare });
    sessions.push(total);
    users.push(total * 0.74);
    engaged.push(total * 0.58);
    conversions.push(conv);
  }

  const budgets: BudgetLine[] = SPECS.map((c) => ({ id: `sample-${c.id}`, campaignId: c.id, label: c.name, amount: c.monthlyBudget }));
  const expenses: ExpenseLine[] = [
    { id: "sx1", date: "2026-12-01", category: "Agency retainer", vendor: "Northlight Media (sample)", amount: 4500 },
    { id: "sx2", date: "2026-12-02", category: "Creative and content", vendor: "Freelance pool (sample)", amount: 2100 },
    { id: "sx3", date: "2026-12-03", category: "Analytics and marketing tools", vendor: "Various SaaS (sample)", amount: 840 },
    { id: "sx4", date: "2026-12-04", category: "Landing page testing", vendor: "Experiment tools (sample)", amount: 600 },
  ];

  cached = {
    isSample: true,
    startDate: SAMPLE_START,
    totalDays: SAMPLE_DAYS,
    campaigns: SPECS.map(({ id, name, type }) => ({ id, name, type })),
    rowsByCampaign,
    analytics: { sessions, users, engaged, conversions },
    sourceRows,
    pageRows,
    deviceRows,
    locationRows,
    budgets,
    monthExpenses: expenses,
    hasAds: true,
    hasAnalytics: true,
  };
  return cached;
}
