import "server-only";
import type { AppSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isRunning, lastYear, matchingSpan, monthsBack, shiftPeriod, spanDays, spanSoFar, todayIn, type DateSpan, type Period } from "./periods";
import { sampleLines } from "./sample";
import { monthlyTrend, summarize, type FinanceLine } from "./summary";

type Supa = Awaited<ReturnType<typeof createClient>>;

export async function financeLines(supabase: Supa, companyId: string, span: DateSpan): Promise<FinanceLine[]> {
  const { data, error } = await supabase.rpc("finance_lines", { p_company: companyId, p_from: span.start, p_to: span.end });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ month: r.month, kind: r.kind as FinanceLine["kind"], label: r.label, amount: Number(r.amount), entries: Number(r.entries) }));
}

/** Has this company recorded or synced any money at all? Until then the pages show labelled sample numbers. */
export async function hasFinanceData(supabase: Supa, companyId: string): Promise<boolean> {
  const found = await Promise.all([
    supabase.from("payments").select("id").eq("company_id", companyId).eq("livemode", true).limit(1),
    supabase.from("revenue_entries").select("id").eq("company_id", companyId).limit(1),
    supabase.from("expenses").select("id").eq("company_id", companyId).limit(1),
    supabase.from("ad_daily_stats").select("campaign_id").eq("company_id", companyId).limit(1),
    supabase.from("meta_ad_daily").select("ad_id").eq("company_id", companyId).limit(1),
  ]);
  const failed = found.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return found.some((r) => (r.data?.length ?? 0) > 0);
}

export type FinanceView = Awaited<ReturnType<typeof loadFinance>>;

/** Everything the Money overview needs for one period, with its fair comparisons and a 12-month trend. */
export async function loadFinance(session: AppSession, period: Period) {
  const today = todayIn(session.timeZone);
  const supabase = await createClient();
  const isSample = !(await hasFinanceData(supabase, session.companyId));
  const read = (span: DateSpan) => (isSample ? Promise.resolve(sampleLines(span)) : financeLines(supabase, session.companyId, span));

  const span = spanSoFar(period, today);
  const months = monthsBack(span.end, 12);
  const [now, before, yearAgo, trend, duplicates] = await Promise.all([
    read(span),
    read(matchingSpan(period, shiftPeriod(period, -1), today)),
    read(matchingSpan(period, lastYear(period), today)),
    read({ start: months[0], end: span.end }),
    isSample ? null : supabase.rpc("finance_possible_duplicates", { p_company: session.companyId }),
  ]);
  // A comparison with a period nobody recorded anything in would read as endless growth, so it is left out.
  return {
    isSample,
    today,
    span,
    running: isRunning(period, today),
    daysSoFar: spanDays(span),
    daysTotal: spanDays(period),
    current: summarize(now),
    previous: before.length ? summarize(before) : null,
    yearAgo: yearAgo.length ? summarize(yearAgo) : null,
    possibleDuplicates: duplicates?.data?.length ?? 0,
    trend: monthlyTrend(trend, months),
  };
}
