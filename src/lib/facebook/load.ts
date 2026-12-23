import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RangeKey } from "@/lib/data/ranges";
import type { DateSpan } from "@/lib/finance/periods";
import type { ResultType } from "@/lib/meta/insights";
import type { Database } from "@/lib/supabase/database.types";
import { SAMPLE_ADS, sampleBreakdown, sampleTotals, sampleTrend } from "./sample";
import { TOTAL_KEYS, addTotals, viewAds, type AdInfo, type AdTotals, type Breakdown } from "./summary";

type Supa = SupabaseClient<Database>;
const SAMPLE_THROUGH = "2026-12-10";
const DAY_MS = 86_400_000;
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** The days a range covers, and the same number of days just before (not for year to date). */
export function spans(range: RangeKey, through: string): { current: DateSpan; previous: DateSpan | null } {
  if (range === "ytd") return { current: { start: `${through.slice(0, 4)}-01-01`, end: through }, previous: null };
  const n = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  return { current: { start: shift(through, 1 - n), end: through }, previous: { start: shift(through, 1 - 2 * n), end: shift(through, -n) } };
}

async function totals(supabase: Supa, companyId: string, span: DateSpan): Promise<Map<string, AdTotals>> {
  const out = new Map<string, AdTotals>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.rpc("meta_ad_totals", { p_company: companyId, p_from: span.start, p_to: span.end }).order("ad_id").range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) out.set(r.ad_id, Object.fromEntries(TOTAL_KEYS.map((k) => [k, Number(r[k])])) as AdTotals);
    if ((data?.length ?? 0) < 1000) return out;
  }
}

export type FacebookView = Awaited<ReturnType<typeof loadFacebook>>;

/** Everything the Facebook page and the AI need for one range. Sample numbers until an account has synced. */
export async function loadFacebook(supabase: Supa, companyId: string, range: RangeKey, minSpend?: number) {
  const { data: newest, error } = await supabase.from("meta_ad_daily").select("stat_date").eq("company_id", companyId).order("stat_date", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const isSample = !newest?.length;
  const { data: reachRows } = await supabase.from("meta_reach").select("range_key, through, reach, frequency").eq("company_id", companyId);
  const reach = (reachRows ?? []).find((r) => r.range_key === range);
  const through = isSample ? SAMPLE_THROUGH : (reach?.through ?? newest![0].stat_date);
  const s = spans(range, through);
  const week = { start: shift(through, -6), end: through };
  const before = { start: shift(through, -27), end: shift(through, -7) };

  const read = (span: DateSpan | null) => (!span ? Promise.resolve(new Map<string, AdTotals>()) : isSample ? Promise.resolve(sampleTotals(span, through)) : totals(supabase, companyId, span));
  const readAds = async (): Promise<AdInfo[]> => {
    if (isSample) return SAMPLE_ADS;
    const out: AdInfo[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error: e } = await supabase.from("meta_ads").select("id, external_id, name, campaign_name, adset_name, status, result_type, creative_type, thumbnail_url, frequency_7d, frequency_prev_7d").eq("company_id", companyId).order("id").range(from, from + 999);
      if (e) throw new Error(e.message);
      out.push(...(data ?? []).map((a) => ({ ...a, result_type: a.result_type as ResultType, creative_type: a.creative_type as AdInfo["creative_type"], frequency_7d: a.frequency_7d === null ? null : Number(a.frequency_7d), frequency_prev_7d: a.frequency_prev_7d === null ? null : Number(a.frequency_prev_7d) })));
      if ((data?.length ?? 0) < 1000) return out;
    }
  };
  const [ads, now, prev, w, b, trend, parts] = await Promise.all([
    readAds(),
    read(s.current),
    read(s.previous),
    read(week),
    read(before),
    isSample ? null : supabase.rpc("meta_trend", { p_company: companyId, p_from: s.current.start, p_to: s.current.end }),
    isSample ? null : supabase.rpc("meta_breakdown", { p_company: companyId, p_from: s.current.start, p_to: s.current.end }),
  ]);
  if (trend?.error || parts?.error) throw new Error((trend?.error ?? parts?.error)!.message);
  const current = addTotals([...now.values()]);
  const previous = prev.size ? addTotals([...prev.values()]) : null;
  const breakdown: Breakdown[] = isSample ? sampleBreakdown(current) : (parts?.data ?? []).map((p) => ({ dimension: p.dimension, value: p.value, spend: Number(p.spend), impressions: Number(p.impressions), link_clicks: Number(p.link_clicks), leads: Number(p.leads) }));
  return {
    isSample,
    through,
    span: s.current,
    current,
    previous,
    reach: isSample ? { reach: Math.round(current.impressions / 2.3), frequency: 2.3 } : reach ? { reach: Number(reach.reach), frequency: Number(reach.frequency) } : null,
    ...viewAds(ads, now, prev, w, b, minSpend),
    trend: isSample ? sampleTrend(s.current) : (trend?.data ?? []).map((t) => ({ stat_date: t.stat_date, spend: Number(t.spend), leads: Number(t.leads) })),
    breakdown,
  };
}

/** Days grouped so a long range stays readable. */
export function groupTrend(days: { stat_date: string; spend: number; leads: number }[], span: DateSpan) {
  const start = Date.parse(`${span.start}T00:00:00Z`);
  const count = Math.round((Date.parse(`${span.end}T00:00:00Z`) - start) / DAY_MS) + 1;
  const step = count > 31 ? 7 : 1;
  const out = Array.from({ length: Math.ceil(count / step) }, (_, i) => ({ label: new Date(start + i * step * DAY_MS).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }), spend: 0, leads: 0 }));
  for (const d of days) {
    const slot = out[Math.floor((Date.parse(`${d.stat_date}T00:00:00Z`) - start) / DAY_MS / step)];
    if (!slot) continue;
    slot.spend += d.spend;
    slot.leads += d.leads;
  }
  return out.map((o) => ({ ...o, spend: Math.round(o.spend * 100) / 100, leads: Math.round(o.leads * 10) / 10 }));
}
