import { sumTotals, type Totals } from "../metrics";
import type { RangeKey } from "./ranges";
import type { BreakdownRow, BudgetRow, CampaignSummary, Dataset, DayRow, MonthInfo, SeriesPoint, SplitDay, SplitRow, Window } from "./types";

const DAY_MS = 86_400_000;

function startMs(ds: Dataset): number {
  return Date.parse(`${ds.startDate}T00:00:00Z`);
}

export function dayDate(ds: Dataset, index: number): Date {
  return new Date(startMs(ds) + index * DAY_MS);
}

export function isoDay(ds: Dataset, index: number): string {
  return dayDate(ds, index).toISOString().slice(0, 10);
}

export function dayLabel(ds: Dataset, index: number): string {
  return dayDate(ds, index).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** Label such as "Dec 10, 2026" for the last day that has data. */
export function dataThrough(ds: Dataset): string {
  return dayDate(ds, ds.totalDays - 1).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function dataThroughIso(ds: Dataset): string {
  return isoDay(ds, ds.totalDays - 1);
}

export function getWindows(ds: Dataset, range: RangeKey): { current: Window; previous: Window | null } {
  const last = dayDate(ds, ds.totalDays - 1);
  let length: number;
  if (range === "ytd") {
    const jan1 = Date.UTC(last.getUTCFullYear(), 0, 1);
    length = Math.min(ds.totalDays, Math.floor((last.getTime() - jan1) / DAY_MS) + 1);
  } else {
    length = Math.min(ds.totalDays, range === "7d" ? 7 : range === "30d" ? 30 : 90);
  }
  const current = { start: ds.totalDays - length, end: ds.totalDays };
  const prevStart = current.start - length;
  return { current, previous: range !== "ytd" && prevStart >= 0 ? { start: prevStart, end: current.start } : null };
}

function totalsFor(rows: DayRow[], w: Window): Totals {
  return sumTotals(rows.slice(w.start, w.end));
}

export function dailyTotals(ds: Dataset): DayRow[] {
  const all = Object.values(ds.rowsByCampaign);
  return Array.from({ length: ds.totalDays }, (_, i) => ({ day: i, ...sumTotals(all.map((rows) => rows[i])) }));
}

export function accountSummary(ds: Dataset, range: RangeKey) {
  const { current, previous } = getWindows(ds, range);
  const totals = dailyTotals(ds);
  return { current: totalsFor(totals, current), previous: previous ? totalsFor(totals, previous) : null, window: current };
}

export function campaignSummaries(ds: Dataset, range: RangeKey): CampaignSummary[] {
  const { current, previous } = getWindows(ds, range);
  return ds.campaigns.map((campaign) => ({
    campaign,
    current: totalsFor(ds.rowsByCampaign[campaign.id], current),
    previous: previous ? totalsFor(ds.rowsByCampaign[campaign.id], previous) : null,
  }));
}

function sumRange(values: number[], w: Window): number {
  let s = 0;
  for (let i = w.start; i < w.end; i++) s += values[i] ?? 0;
  return s;
}

export function dailySeries(ds: Dataset, range: RangeKey): SeriesPoint[] {
  const { current } = getWindows(ds, range);
  const length = current.end - current.start;
  const bucket = length <= 45 ? 1 : length <= 120 ? 3 : 7;
  const totals = dailyTotals(ds);
  const points: SeriesPoint[] = [];
  for (let start = current.start; start < current.end; start += bucket) {
    const end = Math.min(start + bucket, current.end);
    const t = totalsFor(totals, { start, end });
    points.push({
      label: dayLabel(ds, start),
      spend: Math.round(t.spend),
      revenue: Math.round(t.revenue),
      clicks: t.clicks,
      sessions: Math.round(sumRange(ds.analytics.sessions, { start, end })),
    });
  }
  return points;
}

export function analyticsSummary(ds: Dataset, range: RangeKey) {
  const { current, previous } = getWindows(ds, range);
  const totals = dailyTotals(ds);
  const sum = (w: Window) => ({
    sessions: Math.round(sumRange(ds.analytics.sessions, w)),
    users: Math.round(sumRange(ds.analytics.users, w)),
    engaged: Math.round(sumRange(ds.analytics.engaged, w)),
    conversions: Math.round(sumRange(ds.analytics.conversions, w)),
    paidSessions: Math.round(totalsFor(totals, w).clicks * 0.96),
  });
  return { current: sum(current), previous: previous ? sum(previous) : null };
}

function groupLabels(rows: { day: number; label: string; sessions: number; conversions: number }[], w: Window): { label: string; sessions: number; conversions: number }[] {
  const map = new Map<string, { label: string; sessions: number; conversions: number }>();
  for (const r of rows) {
    if (r.day < w.start || r.day >= w.end) continue;
    const e = map.get(r.label) ?? { label: r.label, sessions: 0, conversions: 0 };
    e.sessions += r.sessions;
    e.conversions += r.conversions;
    map.set(r.label, e);
  }
  return [...map.values()].sort((a, b) => b.sessions - a.sessions);
}

function toBreakdown(rows: { label: string; sessions: number; conversions: number }[], totalSessions: number, limit: number): BreakdownRow[] {
  return rows.slice(0, limit).map((r) => ({
    label: r.label,
    sessions: Math.round(r.sessions),
    conversions: Math.round(r.conversions),
    share: totalSessions === 0 ? 0 : r.sessions / totalSessions,
  }));
}

export function sourceBreakdown(ds: Dataset, range: RangeKey): BreakdownRow[] {
  const { current } = getWindows(ds, range);
  return toBreakdown(groupLabels(ds.sourceRows, current), sumRange(ds.analytics.sessions, current), 8);
}

export function landingPages(ds: Dataset, range: RangeKey): BreakdownRow[] {
  const { current } = getWindows(ds, range);
  return toBreakdown(groupLabels(ds.pageRows, current), sumRange(ds.analytics.sessions, current), 8);
}

export function conversionFunnel(ds: Dataset, range: RangeKey) {
  const a = analyticsSummary(ds, range).current;
  return [
    { label: "Sessions", value: a.sessions },
    { label: "Engaged sessions", value: a.engaged },
    { label: "Converted", value: a.conversions },
  ];
}

function splitRows(rows: SplitDay[], w: Window, limit: number): SplitRow[] {
  const map = new Map<string, SplitRow>();
  for (const r of rows) {
    if (r.day < w.start || r.day >= w.end) continue;
    const e = map.get(r.label) ?? { label: r.label, spend: 0, clicks: 0, conversions: 0 };
    e.spend += r.spend;
    e.clicks += r.clicks;
    e.conversions += r.conversions;
    map.set(r.label, e);
  }
  const sorted = [...map.values()].sort((a, b) => b.spend - a.spend);
  if (sorted.length <= limit) return sorted;
  const head = sorted.slice(0, limit - 1);
  const rest = sorted.slice(limit - 1);
  return [...head, { label: "Other", spend: rest.reduce((s, r) => s + r.spend, 0), clicks: rest.reduce((s, r) => s + r.clicks, 0), conversions: rest.reduce((s, r) => s + r.conversions, 0) }];
}

export function deviceSplit(ds: Dataset, range: RangeKey): SplitRow[] {
  return splitRows(ds.deviceRows, getWindows(ds, range).current, 4);
}

export function locationSplit(ds: Dataset, range: RangeKey): SplitRow[] {
  return splitRows(ds.locationRows, getWindows(ds, range).current, 7);
}

// ---- Money ------------------------------------------------------------------

export function monthInfo(ds: Dataset): MonthInfo {
  const last = dayDate(ds, ds.totalDays - 1);
  const year = last.getUTCFullYear();
  const month = last.getUTCMonth();
  return {
    label: last.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
    start: new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10),
    daysElapsed: last.getUTCDate(),
    daysInMonth: new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
  };
}

function monthStartIndex(ds: Dataset): number {
  const m = monthInfo(ds);
  return Math.max(0, ds.totalDays - m.daysElapsed);
}

export function monthBudgets(ds: Dataset): BudgetRow[] {
  const m = monthInfo(ds);
  const start = monthStartIndex(ds);
  return ds.budgets.map((b) => {
    let spent: number;
    if (b.campaignId && ds.rowsByCampaign[b.campaignId]) {
      spent = totalsFor(ds.rowsByCampaign[b.campaignId], { start, end: ds.totalDays }).spend;
    } else {
      spent = ds.monthExpenses.filter((e) => e.category.toLowerCase() === b.label.toLowerCase()).reduce((s, e) => s + e.amount, 0);
    }
    return { id: b.id, campaignId: b.campaignId, label: b.label, budget: b.amount, spent, projected: m.daysElapsed === 0 ? 0 : (spent / m.daysElapsed) * m.daysInMonth };
  });
}

export function expensesByCategory(ds: Dataset): { category: string; vendor: string; total: number }[] {
  const map = new Map<string, { category: string; vendor: string; total: number }>();
  for (const e of ds.monthExpenses) {
    const key = `${e.category}|${e.vendor}`;
    const cur = map.get(key) ?? { category: e.category, vendor: e.vendor, total: 0 };
    cur.total += e.amount;
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}
