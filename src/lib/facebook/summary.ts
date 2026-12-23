import { safeDiv } from "../metrics";
import type { ResultType } from "../meta/insights";

/** Numbers for one ad over one window. */
export type AdTotals = {
  spend: number; impressions: number; link_clicks: number; leads: number; results: number; result_value: number;
  video_starts: number; video_3s: number; video_thruplays: number; video_p25: number; video_p50: number; video_p75: number; video_p100: number; watch_seconds: number;
};
export type AdInfo = {
  id: string; external_id: string; name: string; campaign_name: string; adset_name: string | null; status: string;
  result_type: ResultType; creative_type: "video" | "image" | "other"; thumbnail_url: string | null; frequency_7d: number | null; frequency_prev_7d: number | null;
};
export type Breakdown = { dimension: string; value: string; spend: number; impressions: number; link_clicks: number; leads: number };

export const TOTAL_KEYS = ["spend", "impressions", "link_clicks", "leads", "results", "result_value", "video_starts", "video_3s", "video_thruplays", "video_p25", "video_p50", "video_p75", "video_p100", "watch_seconds"] as const;
export const emptyTotals = (): AdTotals => Object.fromEntries(TOTAL_KEYS.map((k) => [k, 0])) as AdTotals;
export const addTotals = (list: AdTotals[]): AdTotals => list.reduce((a, t) => (TOTAL_KEYS.forEach((k) => (a[k] += t[k])), a), emptyTotals());

export const RESULT_LABELS: Record<ResultType, { one: string; many: string }> = {
  lead: { one: "lead", many: "Leads" },
  message: { one: "conversation", many: "Conversations" },
  call: { one: "call", many: "Calls" },
  purchase: { one: "purchase", many: "Purchases" },
  landing_page_view: { one: "page view", many: "Page views" },
  link_click: { one: "link click", many: "Link clicks" },
  engagement: { one: "engagement", many: "Engagements" },
  thruplay: { one: "full view", many: "Full views" },
  none: { one: "result", many: "Results" },
};

export type Verdict = "winner" | "steady" | "weak" | "early";
export type Grade = "good" | "ok" | "bad";

/** Common rules of thumb for short video ads, shown as a guide and not as Facebook's own score. */
export const BENCHMARKS = { hook: { good: 0.3, ok: 0.2 }, hold: { good: 0.25, ok: 0.15 } };
export const grade = (v: number, b: { good: number; ok: number }): Grade => (v >= b.good ? "good" : v >= b.ok ? "ok" : "bad");

export type AdView = AdInfo & {
  totals: AdTotals;
  costPerResult: number | null;
  /** Average for ads with the same goal, which is the only fair comparison. */
  peerCost: number | null;
  prevCostPerResult: number | null;
  ctr: number;
  hookRate: number;
  holdRate: number;
  avgWatch: number;
  costPerThruplay: number | null;
  verdict: Verdict;
  tired: string | null;
};

const MIN_RESULTS = 3;

/** An ad must have spent about what three results cost before it is judged, so a lucky $5 ad cannot top the list. */
export function defaultMinSpend(ads: { result_type: ResultType; totals: AdTotals }[]): number {
  const contact = ads.filter((a) => ["lead", "message", "call"].includes(a.result_type));
  const t = addTotals((contact.length ? contact : ads).map((a) => a.totals));
  const cost = t.results > 0 ? t.spend / t.results : 0;
  return Math.min(250, Math.max(20, Math.round((cost * 3) / 10) * 10));
}

export function tiredReason(ad: AdInfo, week: AdTotals | undefined, before: AdTotals | undefined): string | null {
  if (!week || !before || week.impressions < 1000 || before.impressions < 1000 || ad.frequency_7d === null) return null;
  const rising = ad.frequency_7d >= 2 && ad.frequency_7d > (ad.frequency_prev_7d ?? 0);
  const now = safeDiv(week.link_clicks, week.impressions);
  const then = safeDiv(before.link_clicks, before.impressions);
  if (!rising || then === 0 || now > then * 0.8) return null;
  return `People saw it ${ad.frequency_7d.toFixed(1)} times this week and clicks fell ${Math.round((1 - now / then) * 100)}%. It is time for a fresh version.`;
}

export function viewAds(ads: AdInfo[], now: Map<string, AdTotals>, previous: Map<string, AdTotals>, week: Map<string, AdTotals>, before: Map<string, AdTotals>, minSpend?: number): { ads: AdView[]; minSpend: number } {
  const active = ads.filter((a) => now.has(a.id)).map((a) => ({ ...a, totals: now.get(a.id)! }));
  const min = minSpend ?? defaultMinSpend(active);
  const peers = new Map<ResultType, AdTotals>();
  for (const a of active) peers.set(a.result_type, addTotals([...(peers.has(a.result_type) ? [peers.get(a.result_type)!] : []), a.totals]));

  const views = active.map((a): AdView => {
    const t = a.totals;
    const peer = peers.get(a.result_type)!;
    const peerCost = a.result_type !== "none" && peer.results > 0 ? peer.spend / peer.results : null;
    const costPerResult = t.results > 0 ? t.spend / t.results : null;
    const p = previous.get(a.id);
    const verdict: Verdict =
      t.spend < min || a.result_type === "none" || peerCost === null ? "early"
      : costPerResult === null ? "weak"
      : costPerResult >= peerCost * 1.4 ? "weak"
      : costPerResult <= peerCost * 0.85 && t.results >= MIN_RESULTS ? "winner"
      : "steady";
    return {
      ...a, costPerResult, peerCost, verdict,
      prevCostPerResult: p && p.results > 0 ? p.spend / p.results : null,
      ctr: safeDiv(t.link_clicks, t.impressions),
      hookRate: safeDiv(t.video_3s, t.impressions),
      holdRate: safeDiv(t.video_thruplays, t.video_3s),
      avgWatch: safeDiv(t.watch_seconds, t.video_starts),
      costPerThruplay: t.video_thruplays > 0 ? t.spend / t.video_thruplays : null,
      tired: tiredReason(a, week.get(a.id), before.get(a.id)),
    };
  });
  const order: Record<Verdict, number> = { winner: 0, steady: 1, weak: 2, early: 3 };
  // Within a group: how far below or above the average of its own kind.
  const score = (v: AdView) => (v.costPerResult !== null && v.peerCost ? v.costPerResult / v.peerCost : Infinity);
  views.sort((a, b) => order[a.verdict] - order[b.verdict] || (score(a) === score(b) ? 0 : score(a) - score(b)) || b.totals.spend - a.totals.spend);
  return { ads: views, minSpend: min };
}

export function funnel(t: AdTotals, type: ResultType): { label: string; value: number }[] {
  return [
    { label: "Shown", value: t.impressions },
    { label: "Watched 3 seconds", value: t.video_3s },
    { label: "Watched to 15 seconds or the end", value: t.video_thruplays },
    { label: "Clicked", value: t.link_clicks },
    ...(["link_click", "thruplay", "none"].includes(type) ? [] : [{ label: RESULT_LABELS[type].many, value: t.results }]),
  ];
}

/** Plain-language next step for one ad. Rules only; the Creative Analyst goes deeper. */
export function advice(a: AdView): string {
  if (a.tired) return a.tired;
  if (a.verdict === "early") return a.result_type === "none" ? "This ad is set to be seen, not to bring in leads, so it has no cost per result." : "Not enough spend yet to judge it fairly.";
  if (a.verdict === "winner") return "Cheaper results than your other ads with the same goal. Consider giving it more budget, and film another one like it.";
  if (a.creative_type === "video" && a.totals.video_3s > 0) {
    if (grade(a.hookRate, BENCHMARKS.hook) === "bad") return "Most people scroll past. Try a stronger first 3 seconds, such as the dirty-to-clean moment right away.";
    if (grade(a.holdRate, BENCHMARKS.hold) === "bad") return "People stop to look but leave early. Try a shorter video that shows the result sooner.";
    if (a.verdict === "weak") return "People watch but few act. Check the offer, the button and the page or form behind it.";
  }
  return a.verdict === "weak" ? "It costs more per result than your other ads with the same goal. Consider pausing it or trying a new version." : "It performs about the same as your other ads.";
}
