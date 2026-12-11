import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSessionState } from "@/lib/auth/session";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { sampleDataset } from "./sample";
import type { BudgetLine, Dataset, DayRow, ExpenseLine, LabelDay, SplitDay } from "./types";

const DAY_MS = 86_400_000;
const MAX_HISTORY_DAYS = 400;
const PAGE = 1000;
const MAX_ROWS = 60_000;

type Supa = SupabaseClient<Database>;
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** PostgREST returns at most 1000 rows per request, so read in pages. */
async function fetchAll<T>(build: (from: number, to: number) => Page<T>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    if (!data?.length) break;
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

async function newestDate(supabase: Supa, table: "ad_daily_stats" | "analytics_daily", companyId: string): Promise<string | null> {
  const { data } = await supabase.from(table).select("stat_date").eq("company_id", companyId).order("stat_date", { ascending: false }).limit(1);
  return data?.[0]?.stat_date ?? null;
}

/** The numbers every dashboard reads: real rows when the company has any, otherwise labelled sample data. */
export const getDataset = cache(async (): Promise<Dataset> => {
  const state = await getSessionState();
  if (state.status !== "ready") return sampleDataset();
  return buildDataset(await createClient(), state.session.companyId);
});

/** Same, for any client (a user's, or the server-side admin client for scheduled jobs). */
export async function buildDataset(supabase: Supa, companyId: string): Promise<Dataset> {
  const [adsNewest, gaNewest] = await Promise.all([newestDate(supabase, "ad_daily_stats", companyId), newestDate(supabase, "analytics_daily", companyId)]);
  if (!adsNewest && !gaNewest) return sampleDataset();

  const endIso = [adsNewest, gaNewest].filter((d): d is string => !!d).sort().at(-1)!;
  const lowerIso = toIso(toMs(endIso) - (MAX_HISTORY_DAYS - 1) * DAY_MS);

  const [campaigns, adRows, gaRows, sourceRaw, pageRaw, dimRaw] = await Promise.all([
    fetchAll((a, b) => supabase.from("ad_campaigns").select("id, name, campaign_type").eq("company_id", companyId).order("name").range(a, b)),
    fetchAll((a, b) =>
      supabase.from("ad_daily_stats").select("campaign_id, stat_date, impressions, clicks, spend, conversions, conversion_value").eq("company_id", companyId).gte("stat_date", lowerIso).order("stat_date").order("campaign_id").range(a, b),
    ),
    fetchAll((a, b) => supabase.from("analytics_daily").select("stat_date, sessions, users, engaged_sessions, conversions").eq("company_id", companyId).gte("stat_date", lowerIso).order("stat_date").range(a, b)),
    fetchAll((a, b) =>
      supabase.from("analytics_source_daily").select("stat_date, source_medium, sessions, conversions").eq("company_id", companyId).gte("stat_date", lowerIso).order("stat_date").order("source_medium").range(a, b),
    ),
    fetchAll((a, b) =>
      supabase.from("analytics_page_daily").select("stat_date, landing_page, sessions, conversions").eq("company_id", companyId).gte("stat_date", lowerIso).order("stat_date").order("landing_page").range(a, b),
    ),
    fetchAll((a, b) =>
      supabase.from("ad_dimension_daily").select("stat_date, dimension, value, spend, clicks, conversions").eq("company_id", companyId).gte("stat_date", lowerIso).order("stat_date").order("dimension").order("value").range(a, b),
    ),
  ]);

  const dates = [...adRows.map((r) => r.stat_date), ...gaRows.map((r) => r.stat_date)].sort();
  const startIso = dates[0] ?? endIso;
  const startMs = toMs(startIso);
  const totalDays = Math.round((toMs(endIso) - startMs) / DAY_MS) + 1;
  const idx = (iso: string) => Math.round((toMs(iso) - startMs) / DAY_MS);

  const emptyRows = (): DayRow[] => Array.from({ length: totalDays }, (_, day) => ({ day, spend: 0, clicks: 0, impressions: 0, conversions: 0, revenue: 0 }));
  const rowsByCampaign: Record<string, DayRow[]> = {};
  for (const c of campaigns) rowsByCampaign[c.id] = emptyRows();
  for (const r of adRows) {
    const target = rowsByCampaign[r.campaign_id]?.[idx(r.stat_date)];
    if (!target) continue;
    target.spend += Number(r.spend);
    target.clicks += Number(r.clicks);
    target.impressions += Number(r.impressions);
    target.conversions += Number(r.conversions);
    target.revenue += Number(r.conversion_value);
  }

  const zero = () => new Array<number>(totalDays).fill(0);
  const analytics = { sessions: zero(), users: zero(), engaged: zero(), conversions: zero() };
  for (const r of gaRows) {
    const i = idx(r.stat_date);
    if (i < 0 || i >= totalDays) continue;
    analytics.sessions[i] += Number(r.sessions);
    analytics.users[i] += Number(r.users);
    analytics.engaged[i] += Number(r.engaged_sessions);
    analytics.conversions[i] += Number(r.conversions);
  }

  const inWindow = (day: number) => day >= 0 && day < totalDays;
  const sourceRows: LabelDay[] = sourceRaw.map((r) => ({ day: idx(r.stat_date), label: r.source_medium, sessions: Number(r.sessions), conversions: Number(r.conversions) })).filter((r) => inWindow(r.day));
  const pageRows: LabelDay[] = pageRaw.map((r) => ({ day: idx(r.stat_date), label: r.landing_page, sessions: Number(r.sessions), conversions: Number(r.conversions) })).filter((r) => inWindow(r.day));
  const split = (dimension: string): SplitDay[] =>
    dimRaw
      .filter((r) => r.dimension === dimension)
      .map((r) => ({ day: idx(r.stat_date), label: r.value, spend: Number(r.spend), clicks: Number(r.clicks), conversions: Number(r.conversions) }))
      .filter((r) => inWindow(r.day));

  // Budgets and expenses for the month of the newest data day.
  const end = new Date(toMs(endIso));
  const monthStart = toIso(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  const monthEnd = toIso(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0));
  const [budgetRows, expenseRows] = await Promise.all([
    supabase.from("budgets").select("id, campaign_id, label, amount").eq("company_id", companyId).eq("period_month", monthStart).order("label"),
    supabase.from("expenses").select("id, spent_on, category, vendor, amount").eq("company_id", companyId).gte("spent_on", monthStart).lte("spent_on", monthEnd).order("spent_on", { ascending: false }).limit(500),
  ]);
  const budgets: BudgetLine[] = (budgetRows.data ?? []).map((b) => ({ id: b.id, campaignId: b.campaign_id, label: b.label, amount: Number(b.amount) }));
  const monthExpenses: ExpenseLine[] = (expenseRows.data ?? []).map((e) => ({ id: e.id, date: e.spent_on, category: e.category, vendor: e.vendor, amount: Number(e.amount) }));

  return {
    isSample: false,
    startDate: startIso,
    totalDays,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name, type: c.campaign_type })),
    rowsByCampaign,
    analytics,
    sourceRows,
    pageRows,
    deviceRows: split("device"),
    locationRows: split("location"),
    budgets,
    monthExpenses,
    hasAds: adRows.length > 0,
    hasAnalytics: gaRows.length > 0,
  };
}
