import "server-only";
import type { AppSession } from "@/lib/auth/session";
import { RANGES, type RangeKey } from "@/lib/data/ranges";
import type { Dataset } from "@/lib/data/types";
import { loadFacebook, type FacebookView } from "@/lib/facebook/load";
import { RESULT_LABELS } from "@/lib/facebook/summary";
import { financeLines, hasFinanceData, loadFinance } from "@/lib/finance/load";
import { monthsBack, parsePeriod, todayIn, type DateSpan } from "@/lib/finance/periods";
import type { FinanceLine } from "@/lib/finance/summary";
import { readLeadLines } from "@/lib/leads/load";
import { leadDates, leadSummaryFor, sampleLeads } from "@/lib/leads/summary";
import type { createClient } from "@/lib/supabase/server";
import type { RunExtra } from "./extra-tool-defs";
import type { SourceQuality } from "./advisors";

type Supa = Awaited<ReturnType<typeof createClient>>;
const r2 = (n: number) => Math.round(n * 100) / 100;
const orNull = (n: number | null) => (n === null ? null : r2(n));

async function sourceQuality(supabase: Supa, companyId: string, span: DateSpan): Promise<SourceQuality[]> {
  const { data, error } = await supabase.rpc("lead_quality", { p_company: companyId, p_from: span.start, p_to: span.end });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ source: r.source, contacts: Number(r.contacts), paying: Number(r.paying), income: Number(r.income) }));
}

const daysBack = (today: string, range: RangeKey): DateSpan => {
  const days = range === "7d" ? 6 : range === "30d" ? 29 : 89;
  return { start: range === "ytd" ? `${today.slice(0, 4)}-01-01` : new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10), end: today };
};

export function facebookFacts(fb: FacebookView) {
  return {
    dates: fb.span,
    isSampleData: fb.isSample,
    spend: r2(fb.current.spend),
    leads: r2(fb.current.leads),
    costPerLead: fb.current.leads > 0 ? r2(fb.current.spend / fb.current.leads) : null,
    previous: fb.previous && { spend: r2(fb.previous.spend), leads: r2(fb.previous.leads) },
    // Only the ads that matter most, so one answer stays cheap.
    ads: [...fb.ads].sort((a, b) => b.totals.spend - a.totals.spend).slice(0, 20).map((a) => ({
      name: a.name, campaign: a.campaign_name, type: a.creative_type, goal: RESULT_LABELS[a.result_type].many, spend: r2(a.totals.spend), results: r2(a.totals.results), costPerResult: orNull(a.costPerResult), averageForThisGoal: orNull(a.peerCost),
      watched3SecondsPercent: r2(a.hookRate * 100), keptWatchingPercent: r2(a.holdRate * 100), clickPercent: r2(a.ctr * 100), verdict: a.verdict, tired: a.tired,
    })),
  };
}

async function leadFacts(supabase: Supa, companyId: string, ds: Dataset, range: RangeKey) {
  const dates = leadDates(ds, range);
  const lines = ds.isSample ? sampleLeads(ds, range) : { now: (await readLeadLines(supabase, companyId, dates.current)) ?? [], before: await readLeadLines(supabase, companyId, dates.previous) };
  return { dates: dates.current, isSampleData: ds.isSample, ...leadSummaryFor(ds, range, lines.now, lines.before) };
}

/** Runs one of the database tools for Ask AI. Uses the signed-in person's own access, so it can never show more than they may see. */
export function extraTools(supabase: Supa, session: AppSession, ds: Dataset): RunExtra {
  return async (name, input) => {
    const arg = (input ?? {}) as { range?: unknown; period?: unknown };
    const range = RANGES.find((r) => r.key === arg.range)?.key ?? "30d";
    if (name === "get_finances") {
      const period = parsePeriod(typeof arg.period === "string" ? arg.period : undefined, todayIn(session.timeZone));
      const f = await loadFinance(session, period);
      return { period: period.label, dates: f.span, stillRunning: f.running, isSampleData: f.isSample, current: f.current, sameDaysPreviousPeriod: f.previous, sameDaysLastYear: f.yearAgo };
    }
    if (name === "get_facebook_ads") return facebookFacts(await loadFacebook(supabase, session.companyId, range));
    if (name === "get_leads") return leadFacts(supabase, session.companyId, ds, range);
    const span = daysBack(todayIn(session.timeZone), range);
    return { dates: span, sources: await sourceQuality(supabase, session.companyId, span) };
  };
}

/** Everything the new advisors look at, read once. Parts that are still sample data come back as null. */
export async function loadFacts(supabase: Supa, session: AppSession, ds: Dataset, range: RangeKey) {
  const today = todayIn(session.timeZone);
  const months = monthsBack(today, 25);
  const [fb, real, leads] = await Promise.all([loadFacebook(supabase, session.companyId, range), hasFinanceData(supabase, session.companyId), ds.isSample ? null : leadFacts(supabase, session.companyId, ds, range)]);
  const lines: FinanceLine[] = real ? await financeLines(supabase, session.companyId, { start: months[0], end: today }) : [];
  // People need time to become customers, so quality always looks back 90 days or more.
  const quality = await sourceQuality(supabase, session.companyId, daysBack(today, range === "ytd" ? "ytd" : "90d"));
  return { today, range, rangeLabel: RANGES.find((r) => r.key === range)!.longLabel.toLowerCase(), facebook: fb.isSample ? null : fb, leads, financeLines: lines, quality };
}
export type Facts = Awaited<ReturnType<typeof loadFacts>>;
