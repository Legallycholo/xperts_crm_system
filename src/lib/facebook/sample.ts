import type { DateSpan } from "../finance/periods";
import { TOTAL_KEYS, type AdInfo, type AdTotals, type Breakdown } from "./summary";

/** Illustrative Facebook ads shown until an account is connected. Nothing here is real. */
type Spec = { name: string; campaign: string; type: AdInfo["result_type"]; creative: AdInfo["creative_type"]; daily: number; cpm: number; ctr: number; hook: number; hold: number; cost: number; watch: number; freq: [number, number]; fading?: boolean };

const SPECS: Spec[] = [
  { name: "Driveway before and after", campaign: "Leads - House washing", type: "lead", creative: "video", daily: 34, cpm: 11, ctr: 0.021, hook: 0.41, hold: 0.33, cost: 19, watch: 9.4, freq: [1.7, 1.6] },
  { name: "Black roof stains gone in 10 min", campaign: "Leads - Roof cleaning", type: "lead", creative: "video", daily: 28, cpm: 12, ctr: 0.018, hook: 0.36, hold: 0.29, cost: 24, watch: 8.1, freq: [1.9, 1.8] },
  { name: "Owner intro: why soft wash", campaign: "Leads - House washing", type: "lead", creative: "video", daily: 22, cpm: 13, ctr: 0.009, hook: 0.16, hold: 0.27, cost: 52, watch: 6.2, freq: [1.6, 1.5] },
  { name: "Spring offer: 15% off", campaign: "Leads - House washing", type: "lead", creative: "image", daily: 18, cpm: 10, ctr: 0.013, hook: 0, hold: 0, cost: 33, watch: 0, freq: [2.1, 2.0] },
  { name: "Message us for a quote", campaign: "Messages - Local", type: "message", creative: "video", daily: 16, cpm: 9, ctr: 0.016, hook: 0.31, hold: 0.22, cost: 11, watch: 7.0, freq: [3.4, 2.6], fading: true },
  { name: "Storefront cleaning, one night", campaign: "Leads - Commercial", type: "lead", creative: "video", daily: 14, cpm: 15, ctr: 0.012, hook: 0.27, hold: 0.12, cost: 61, watch: 4.3, freq: [1.4, 1.4] },
  { name: "Satisfying patio clean", campaign: "Brand - Video views", type: "thruplay", creative: "video", daily: 9, cpm: 6, ctr: 0.005, hook: 0.48, hold: 0.38, cost: 0.03, watch: 11.8, freq: [1.8, 1.7] },
];

export const SAMPLE_ADS: AdInfo[] = SPECS.map((s, i) => ({ id: `sample-${i}`, external_id: "", name: s.name, campaign_name: s.campaign, adset_name: "Homeowners 30-65, 25 miles", status: "ACTIVE", result_type: s.type, creative_type: s.creative, thumbnail_url: null, frequency_7d: s.freq[0], frequency_prev_7d: s.freq[1] }));

const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const wave = (day: number, seed: number) => 1 + 0.18 * Math.sin(day / 5 + seed) + 0.08 * Math.sin(day / 1.9 + seed * 2);

function dayTotals(s: Spec, seed: number, day: number, end: number): AdTotals {
  const spend = s.daily * wave(day, seed);
  const impressions = (spend / s.cpm) * 1000;
  const ctr = s.fading && end - day < 7 ? s.ctr * 0.55 : s.ctr;
  const video_3s = impressions * s.hook;
  const video_thruplays = video_3s * s.hold;
  const results = s.type === "thruplay" ? video_thruplays : spend / (s.cost * wave(day, seed + 3));
  const starts = s.hook > 0 ? impressions * 0.82 : 0;
  return { spend, impressions, link_clicks: impressions * ctr, leads: s.type === "thruplay" ? 0 : results, results, result_value: 0, video_starts: starts, video_3s, video_thruplays, video_p25: video_3s * 0.7, video_p50: video_3s * 0.48, video_p75: video_3s * 0.34, video_p100: video_3s * 0.22, watch_seconds: starts * s.watch };
}

export function sampleTotals(span: DateSpan, through: string): Map<string, AdTotals> {
  const [a, b, end] = [dayNumber(span.start), dayNumber(span.end), dayNumber(through)];
  return new Map(
    SPECS.map((s, i) => {
      const t = Object.fromEntries(TOTAL_KEYS.map((k) => [k, 0])) as AdTotals;
      for (let d = a; d <= b; d++) {
        const x = dayTotals(s, i + 1, d, end);
        for (const k of TOTAL_KEYS) t[k] += x[k];
      }
      for (const k of TOTAL_KEYS) t[k] = k === "spend" ? Math.round(t[k] * 100) / 100 : Math.round(t[k]);
      return [`sample-${i}`, t];
    }),
  );
}

export function sampleTrend(span: DateSpan): { stat_date: string; spend: number; leads: number }[] {
  const out = [];
  for (let d = dayNumber(span.start); d <= dayNumber(span.end); d++) {
    const all = SPECS.map((s, i) => dayTotals(s, i + 1, d, dayNumber(span.end)));
    out.push({ stat_date: new Date(d * 86_400_000).toISOString().slice(0, 10), spend: all.reduce((n, t) => n + t.spend, 0), leads: all.reduce((n, t) => n + t.leads, 0) });
  }
  return out;
}

const SHARES: [string, string, number, number][] = [
  ["placement", "Facebook Feed", 0.42, 0.44], ["placement", "Instagram Reels", 0.24, 0.3], ["placement", "Facebook Reels", 0.17, 0.14], ["placement", "Instagram Feed", 0.1, 0.08], ["placement", "Facebook Marketplace", 0.07, 0.04],
  ["device", "iPhone", 0.51, 0.55], ["device", "Android Smartphone", 0.41, 0.39], ["device", "Desktop", 0.08, 0.06],
  ["age", "25-34", 0.12, 0.07], ["age", "35-44", 0.27, 0.28], ["age", "45-54", 0.29, 0.34], ["age", "55-64", 0.21, 0.22], ["age", "65+", 0.11, 0.09],
  ["gender", "Female", 0.54, 0.59], ["gender", "Male", 0.44, 0.39], ["gender", "Unknown", 0.02, 0.02],
];
export const sampleBreakdown = (t: AdTotals): Breakdown[] => SHARES.map(([dimension, value, spend, leads]) => ({ dimension, value, spend: t.spend * spend, impressions: Math.round(t.impressions * spend), link_clicks: Math.round(t.link_clicks * leads), leads: Math.round(t.leads * leads) }));
