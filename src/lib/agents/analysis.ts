import "server-only";
import type { AppSession } from "@/lib/auth/session";
import { buildCrmFindings } from "@/lib/crm/findings";
import type { RangeKey } from "@/lib/data/ranges";
import type { Dataset } from "@/lib/data/types";
import { hasAiKey } from "@/lib/env";
import { periodContaining } from "@/lib/finance/periods";
import { summarize } from "@/lib/finance/summary";
import type { createClient } from "@/lib/supabase/server";
import { channelAdvisor, creativeAnalyst, leadQualityAnalyst, quarterPlanner, type Channel } from "./advisors";
import { adsAnalyst } from "./ads-analyst";
import { anomalyWatcher } from "./anomaly-watcher";
import { aiBudget, meterFor } from "./budget";
import { budgetAdvisor } from "./budget-advisor";
import { claudeModel } from "./claude";
import { facebookFacts, loadFacts, type Facts } from "./facts";
import { runAllAgents, storeFindings } from "./run";
import { strategist } from "./strategist";
import { runTool } from "./tools";
import type { Finding } from "./types";

type Supa = Awaited<ReturnType<typeof createClient>>;
const MAX_STRATEGIST_PER_DAY = 5;

export function channelsFrom(f: Facts, googleSpend: number): Channel[] {
  return [...(f.leads ? [{ name: "Google", spend: googleSpend, leads: f.leads.adLeads }] : []), ...(f.facebook ? [{ name: "Facebook", spend: f.facebook.current.spend, leads: f.facebook.current.leads }] : [])];
}

/** Runs every agent that has real data. Null means there is nothing real to look at yet. */
export async function analyze(supabase: Supa, session: AppSession, ds: Dataset, range: RangeKey) {
  const [f, crm] = await Promise.all([loadFacts(supabase, session, ds, range), buildCrmFindings(supabase, session.companyId)]);
  if (ds.isSample && !f.facebook && f.financeLines.length === 0 && f.quality.length === 0) return null;

  const google = ds.isSample ? null : (runTool("get_account_summary", { range }, ds) as { current: { spend: number } });
  const channels = channelsFrom(f, google?.current.spend ?? 0);
  const extra = [
    { agent: "creative_analyst" as const, findings: f.facebook ? creativeAnalyst(f.facebook.ads, f.rangeLabel) : [] },
    { agent: "channel_advisor" as const, findings: channelAdvisor(channels, f.rangeLabel) },
    { agent: "lead_quality" as const, findings: leadQualityAnalyst(f.quality, channels) },
    { agent: "quarter_planner" as const, findings: quarterPlanner(f.financeLines, f.today) },
    { agent: "crm_segmenter" as const, findings: crm },
  ];
  const o = { companyId: session.companyId, userId: session.userId, ds, range };
  const result = await runAllAgents(supabase, { ...o, extra });

  const second = async (): Promise<{ note: string; count: number }> => {
    if (!hasAiKey()) return { count: 0, note: "" };
    const budget = await aiBudget(supabase, session.companyId);
    if (budget.left <= 0) return { count: 0, note: " The monthly AI limit is used up, so the AI Strategist did not run." };
    if (budget.analysesToday >= MAX_STRATEGIST_PER_DAY) return { count: 0, note: ` The AI Strategist already ran ${MAX_STRATEGIST_PER_DAY} times in the last day.` };
    const short = (list: Finding[]) => list.map((x) => ({ kind: x.kind, subject: x.subject, body: x.body }));
    const months = [...new Set(f.financeLines.map((l) => l.month))].sort().slice(-13);
    const data = {
      today: f.today,
      dateRange: f.rangeLabel,
      google: google && { summary: google, campaigns: (runTool("get_campaign_performance", { range }, ds) as { campaigns: unknown[] }).campaigns.slice(0, 20), notes: short([...budgetAdvisor(ds, range), ...adsAnalyst(ds, range)]), alerts: anomalyWatcher(ds).map((a) => a.title) },
      googleAndWebsiteLeads: f.leads,
      facebook: f.facebook && facebookFacts(f.facebook),
      companyMoneyByMonth: months.map((m) => {
        const s = summarize(f.financeLines.filter((l) => l.month === m));
        return { month: periodContaining("month", m).label, income: s.income, costs: s.costs, adSpend: s.adSpend, profit: s.profit };
      }),
      leadSources: f.quality,
      agentNotes: Object.fromEntries(extra.map((e) => [e.agent, short(e.findings)])),
    };
    try {
      const found = await strategist(data, meterFor(supabase, session.companyId, "strategist", budget.left));
      return { count: await storeFindings(supabase, o, "strategist", found, claudeModel()), note: "" };
    } catch (e) {
      console.error("AI Strategist failed:", e instanceof Error ? e.message : e);
      return { count: 0, note: " Claude did not answer, so these come from the built-in rules only." };
    }
  };
  const ai = await second();
  return { recommendations: result.recommendations + ai.count, alerts: result.alerts, note: ai.note };
}
