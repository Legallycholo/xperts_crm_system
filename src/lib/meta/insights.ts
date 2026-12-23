/** Turns Meta's answers into our columns. Pure, so it is tested on example answers. */

type Action = { action_type: string; value: string };
export type InsightRow = {
  ad_id?: string; ad_name?: string; adset_name?: string; campaign_id?: string; campaign_name?: string;
  objective?: string; optimization_goal?: string; date_start?: string;
  spend?: string; impressions?: string; reach?: string; frequency?: string; inline_link_clicks?: string;
  actions?: Action[]; action_values?: Action[];
  video_play_actions?: Action[]; video_thruplay_watched_actions?: Action[]; video_avg_time_watched_actions?: Action[];
  video_p25_watched_actions?: Action[]; video_p50_watched_actions?: Action[]; video_p75_watched_actions?: Action[]; video_p100_watched_actions?: Action[];
  publisher_platform?: string; platform_position?: string; impression_device?: string; age?: string; gender?: string;
};

export const AD_FIELDS = [
  "ad_id", "ad_name", "adset_name", "campaign_id", "campaign_name", "objective", "optimization_goal", "spend", "impressions", "inline_link_clicks", "actions", "action_values",
  "video_play_actions", "video_thruplay_watched_actions", "video_avg_time_watched_actions", "video_p25_watched_actions", "video_p50_watched_actions", "video_p75_watched_actions", "video_p100_watched_actions",
].join(",");

export type ResultType = "lead" | "message" | "call" | "purchase" | "landing_page_view" | "link_click" | "engagement" | "thruplay" | "none";

const num = (v: string | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const cents = (n: number) => Math.round(n * 100) / 100;
const first = (list: Action[] | undefined) => num(list?.[0]?.value);
const action = (list: Action[] | undefined, ...types: string[]) => {
  for (const t of types) {
    const hit = list?.find((a) => a.action_type === t);
    if (hit) return num(hit.value);
  }
  return 0;
};

/** What Facebook was asked to get for this ad. */
export function resultType(goal = "", objective = ""): ResultType {
  if (/LEAD/.test(goal)) return "lead";
  if (/CONVERSATIONS|MESSAG/.test(goal)) return "message";
  if (/CALL/.test(goal)) return "call";
  if (/LANDING_PAGE/.test(goal)) return "landing_page_view";
  if (/LINK_CLICKS/.test(goal)) return "link_click";
  if (/THRUPLAY|VIDEO/.test(goal)) return "thruplay";
  if (/ENGAGEMENT|PAGE_LIKES|PROFILE/.test(goal)) return "engagement";
  if (/REACH|IMPRESSIONS|RECALL/.test(goal)) return "none";
  if (/CONVERSIONS|VALUE/.test(goal)) return /SALES|CONVERSIONS|CATALOG/.test(objective) ? "purchase" : "lead";
  return /LEAD/.test(objective) ? "lead" : /SALES/.test(objective) ? "purchase" : /TRAFFIC|LINK/.test(objective) ? "link_click" : /VIDEO/.test(objective) ? "thruplay" : "none";
}

// "lead" already includes Facebook forms and website leads, so its parts are only used when the total is missing.
const formLeads = (a: Action[] | undefined) =>
  a?.some((x) => x.action_type === "lead") ? action(a, "lead") : action(a, "onsite_conversion.lead_grouped") + action(a, "offsite_conversion.fb_pixel_lead");
const messages = (a: Action[] | undefined) => action(a, "onsite_conversion.messaging_conversation_started_7d");
const calls = (a: Action[] | undefined) => action(a, "click_to_call_call_confirm");

/** Everyone who got in touch from an ad: forms, new message conversations and calls. */
export const leadsOf = (a: Action[] | undefined) => cents(formLeads(a) + messages(a) + calls(a));

function resultsOf(type: ResultType, r: InsightRow): number {
  const a = r.actions;
  switch (type) {
    case "lead": return formLeads(a);
    case "message": return messages(a);
    case "call": return calls(a);
    case "purchase": return action(a, "omni_purchase", "purchase");
    case "landing_page_view": return action(a, "landing_page_view");
    case "link_click": return num(r.inline_link_clicks);
    case "engagement": return action(a, "post_engagement");
    case "thruplay": return first(r.video_thruplay_watched_actions);
    case "none": return 0;
  }
}

export type AdDay = {
  stat_date: string; spend: number; impressions: number; link_clicks: number; leads: number; results: number; result_value: number;
  video_starts: number; video_3s: number; video_thruplays: number; video_p25: number; video_p50: number; video_p75: number; video_p100: number; watch_seconds: number;
};

export function toAdDay(r: InsightRow): { external_id: string; type: ResultType; row: AdDay } | null {
  if (!r.ad_id || !r.date_start) return null;
  const type = resultType(r.optimization_goal, r.objective);
  const starts = first(r.video_play_actions);
  return {
    external_id: r.ad_id,
    type,
    row: {
      stat_date: r.date_start,
      spend: cents(num(r.spend)),
      impressions: Math.round(num(r.impressions)),
      link_clicks: Math.round(num(r.inline_link_clicks)),
      leads: leadsOf(r.actions),
      results: cents(resultsOf(type, r)),
      result_value: cents(action(r.action_values, "omni_purchase", "purchase")),
      video_starts: Math.round(starts),
      video_3s: Math.round(action(r.actions, "video_view")),
      video_thruplays: Math.round(first(r.video_thruplay_watched_actions)),
      video_p25: Math.round(first(r.video_p25_watched_actions)),
      video_p50: Math.round(first(r.video_p50_watched_actions)),
      video_p75: Math.round(first(r.video_p75_watched_actions)),
      video_p100: Math.round(first(r.video_p100_watched_actions)),
      watch_seconds: cents(first(r.video_avg_time_watched_actions) * starts),
    },
  };
}

const words = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** "facebook" + "facebook_reels" becomes "Facebook Reels". */
export function placementLabel(platform = "", position = ""): string {
  const p = words(platform || "unknown");
  const pos = words(position.replace(new RegExp(`^${platform}_`), ""));
  return pos && pos !== p ? `${p} ${pos}` : p;
}

export type Dimension = "placement" | "device" | "age" | "gender";
export const DIMENSIONS: { dimension: Dimension; breakdowns: string; label: (r: InsightRow) => string }[] = [
  { dimension: "placement", breakdowns: "publisher_platform,platform_position", label: (r) => placementLabel(r.publisher_platform, r.platform_position) },
  { dimension: "device", breakdowns: "impression_device", label: (r) => words(r.impression_device ?? "unknown").replace(/^Iphone/, "iPhone").replace(/^Ipad/, "iPad").replace(/^Ipod/, "iPod") },
  { dimension: "age", breakdowns: "age", label: (r) => r.age ?? "Unknown" },
  { dimension: "gender", breakdowns: "gender", label: (r) => words(r.gender ?? "unknown") },
];

export function toDimension(dimension: Dimension, label: string, r: InsightRow) {
  return { stat_date: r.date_start!, dimension, value: label.slice(0, 120), spend: cents(num(r.spend)), impressions: Math.round(num(r.impressions)), link_clicks: Math.round(num(r.inline_link_clicks)), leads: leadsOf(r.actions) };
}

export type AdListing = {
  id: string; name?: string; effective_status?: string;
  adset?: { name?: string }; campaign?: { id?: string; name?: string; objective?: string };
  creative?: { object_type?: string; video_id?: string; thumbnail_url?: string; image_url?: string };
};

export function creativeOf(ad: AdListing): { creative_type: "video" | "image" | "other"; thumbnail_url: string | null } {
  const c = ad.creative;
  const type = c?.video_id || c?.object_type === "VIDEO" ? "video" : c?.image_url || c?.object_type === "PHOTO" ? "image" : "other";
  const url = c?.thumbnail_url ?? c?.image_url ?? null;
  return { creative_type: type, thumbnail_url: url && url.startsWith("https://") && url.length <= 2000 ? url : null };
}
