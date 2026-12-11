import { formatCurrency, formatNumber } from "../metrics";
import { dailyTotals, isoDay } from "../data/compute";
import type { Dataset } from "../data/types";
import type { AlertDraft } from "./types";

const RECENT = 3; // days compared against the 14 days before them
const BASELINE = 14;

type Metric = { key: string; label: string; recent: number; baseline: number; minBaseline: number; format: (n: number) => string; lowerIsBad?: boolean };

/** Flags sudden jumps or drops. Compares the latest 3 days with the same length of time at the previous 14-day pace. */
export function anomalyWatcher(ds: Dataset): AlertDraft[] {
  if (ds.isSample || ds.totalDays < RECENT + BASELINE) return [];
  const totals = dailyTotals(ds);
  const last = ds.totalDays;
  const recentRows = totals.slice(last - RECENT, last);
  const baseRows = totals.slice(last - RECENT - BASELINE, last - RECENT);
  const sum = (rows: typeof totals, k: "spend" | "clicks" | "conversions" | "revenue") => rows.reduce((s, r) => s + r[k], 0);
  const sumArr = (arr: number[], from: number, to: number) => arr.slice(from, to).reduce((s, v) => s + v, 0);
  const scale = RECENT / BASELINE;
  const dataDate = isoDay(ds, last - 1);

  const metrics: Metric[] = [];
  if (ds.hasAds) {
    metrics.push(
      { key: "spend", label: "Ad spend", recent: sum(recentRows, "spend"), baseline: sum(baseRows, "spend") * scale, minBaseline: 50, format: formatCurrency },
      { key: "clicks", label: "Clicks", recent: sum(recentRows, "clicks"), baseline: sum(baseRows, "clicks") * scale, minBaseline: 30, format: formatNumber },
      { key: "conversions", label: "Conversions", recent: sum(recentRows, "conversions"), baseline: sum(baseRows, "conversions") * scale, minBaseline: 5, format: formatNumber },
      { key: "revenue", label: "Attributed revenue", recent: sum(recentRows, "revenue"), baseline: sum(baseRows, "revenue") * scale, minBaseline: 100, format: formatCurrency },
    );
  }
  if (ds.hasAnalytics) {
    metrics.push({
      key: "sessions",
      label: "Website sessions",
      recent: sumArr(ds.analytics.sessions, last - RECENT, last),
      baseline: sumArr(ds.analytics.sessions, last - RECENT - BASELINE, last - RECENT) * scale,
      minBaseline: 100,
      format: formatNumber,
    });
  }

  const alerts: AlertDraft[] = [];
  for (const m of metrics) {
    if (m.baseline < m.minBaseline) continue;
    const change = (m.recent - m.baseline) / m.baseline;
    if (Math.abs(change) < 0.4) continue;
    const direction = change < 0 ? "down" : "up";
    const pct = Math.round(Math.abs(change) * 100);
    alerts.push({
      dedupeKey: `${m.key}:${direction}:${dataDate}`,
      severity: Math.abs(change) >= 0.6 ? "critical" : "warning",
      title: `${m.label} ${direction === "down" ? "dropped" : "jumped"} ${pct}%`,
      body: `The last ${RECENT} days total ${m.format(m.recent)} against ${m.format(m.baseline)} at the previous ${BASELINE}-day pace. Check campaign status, budgets and tracking.`,
      metric: m.key,
      dataDate,
    });
  }

  // A silent stop is the most expensive kind of change to miss.
  if (ds.hasAds) {
    const lastDay = totals[last - 1];
    const avgSpend = sum(baseRows, "spend") / BASELINE;
    if (lastDay.spend === 0 && avgSpend >= 50) {
      alerts.push({ dedupeKey: `spend:stopped:${dataDate}`, severity: "critical", title: "No ad spend recorded yesterday", body: `Spend was $0 on ${dataDate}, against about ${formatCurrency(avgSpend)} a day before. Campaigns may be paused, out of budget or disapproved.`, metric: "spend", dataDate });
    }
  }
  return alerts;
}
