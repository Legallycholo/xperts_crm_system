import { dataThrough, monthBudgets, monthInfo, accountSummary } from "../data/compute";
import { RANGES, type RangeKey } from "../data/ranges";
import type { Dataset } from "../data/types";
import { formatCurrency, formatCurrencyCents, formatMultiple, formatNumber, roas } from "../metrics";
import { recommendations } from "../recommendations";
import { adsAnalyst } from "./ads-analyst";
import { anomalyWatcher } from "./anomaly-watcher";
import { weeklyBriefing } from "./weekly-briefing";
import { deviceSplit, locationSplit, sourceBreakdown } from "../data/compute";


const HELP = "I can answer questions about where to spend, what is wasting money, budget pace, devices, locations, traffic sources, recent changes and last week's results. Try one of the suggested questions. Free-form questions need an Anthropic API key to be added to the server.";

/** Answers without an AI model: keyword intent matching over the same read-only data the AI tools use. */
export function ruleAnswer(question: string, ds: Dataset, range: RangeKey): string {
  const q = question.toLowerCase();
  const label = RANGES.find((r) => r.key === range)!.longLabel.toLowerCase();
  const foot = `\n\nBased on ${ds.isSample ? "sample" : "your"} data for the ${label}, through ${dataThrough(ds)}.`;
  if (!ds.hasAds && !ds.hasAnalytics) return "There is no ad or traffic data yet. Connect Google or import a report on the Integrations page, then ask again.";

  const recs = recommendations(ds, range);
  if (/(spend next|where should|more budget|increase|invest|scale)/.test(q)) {
    const top = recs.filter((r) => r.action === "increase").slice(0, 3);
    return top.length ? `Best candidates for more budget:\n${top.map((r) => `- ${r.campaign.name}: ${formatMultiple(r.roas)} return on ad spend, ${formatCurrencyCents(r.cpa)} per conversion`).join("\n")}${foot}` : `No campaign clearly stands out for more budget right now.${foot}`;
  }
  if (/(waste|worst|cut|reduce|poor|losing|not working)/.test(q)) {
    const worst = [...recs].reverse().slice(0, 3);
    const findings = adsAnalyst(ds, range).slice(0, 2);
    return `Weakest returns:\n${worst.map((r) => `- ${r.campaign.name}: ${formatMultiple(r.roas)} on ${formatCurrency(r.spend)} spent`).join("\n")}${findings.length ? `\n\nAlso worth a look:\n${findings.map((f) => `- ${f.subject}`).join("\n")}` : ""}${foot}`;
  }
  if (/(budget|pace|on track|over)/.test(q)) {
    const rows = monthBudgets(ds);
    if (!rows.length) return "No budgets are set for this month yet. Add them on the Money page.";
    const m = monthInfo(ds);
    const over = rows.filter((r) => r.projected > r.budget);
    const budget = rows.reduce((s, r) => s + r.budget, 0);
    const spent = rows.reduce((s, r) => s + r.spent, 0);
    return `${m.label}: ${formatCurrency(spent)} spent of ${formatCurrency(budget)} after ${m.daysElapsed} days. ${over.length === 0 ? "Every budget line is on pace to stay within its budget." : `On pace to exceed budget: ${over.map((r) => r.label).join(", ")}.`}`;
  }
  if (/(device|mobile|desktop|tablet)/.test(q)) return `By device:\n${deviceSplit(ds, range).map((d) => `- ${d.label}: ${formatCurrency(d.spend)}, ${formatNumber(d.clicks)} clicks, ${formatNumber(d.conversions)} conversions`).join("\n")}${foot}`;
  if (/(location|state|region|city|where are the clicks|geograph)/.test(q)) return `By location:\n${locationSplit(ds, range).map((d) => `- ${d.label}: ${formatCurrency(d.spend)}, ${formatNumber(d.clicks)} clicks`).join("\n")}${foot}`;
  if (/(source|traffic|organic|channel|sessions)/.test(q)) return ds.hasAnalytics ? `Top traffic sources:\n${sourceBreakdown(ds, range).slice(0, 5).map((s) => `- ${s.label}: ${formatNumber(s.sessions)} sessions, ${formatNumber(s.conversions)} conversions`).join("\n")}${foot}` : "Google Analytics data has not been connected or imported yet.";
  if (/(alert|anomal|drop|spike|wrong|unusual|change)/.test(q)) {
    const alerts = anomalyWatcher(ds);
    return alerts.length ? `Recent changes worth checking:\n${alerts.map((a) => `- ${a.title}. ${a.body}`).join("\n")}` : `Nothing unusual in the latest days.${foot}`;
  }
  if (/(week|briefing|last week|summary)/.test(q)) {
    const b = weeklyBriefing(ds)[0];
    return b ? `${b.subject}: ${b.body}` : "A weekly briefing needs at least 14 days of ad data.";
  }
  if (/(overall|how is|doing|performance|roas|return)/.test(q)) {
    const { current } = accountSummary(ds, range);
    return `${formatCurrency(current.spend)} spent, ${formatCurrency(current.revenue)} attributed revenue, ${formatMultiple(roas(current.revenue, current.spend))} return on ad spend.${foot}`;
  }
  return HELP;
}
