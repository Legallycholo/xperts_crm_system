import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { buildDataset } from "../data/load";
import { dataThroughIso } from "../data/compute";
import type { RangeKey } from "../data/ranges";
import type { Dataset } from "../data/types";
import { adsAnalyst } from "./ads-analyst";
import { anomalyWatcher } from "./anomaly-watcher";
import { budgetAdvisor } from "./budget-advisor";
import type { AgentId, Finding } from "./types";
import { weeklyBriefing } from "./weekly-briefing";

type Supa = SupabaseClient<Database>;

type SavedAgent = Exclude<AgentId, "anomaly_watcher">;
type Options = { companyId: string; userId: string | null; ds: Dataset; range: RangeKey; extra?: { agent: SavedAgent; findings: Finding[] }[] };

async function logRun(supabase: Supa, o: Options, agent: AgentId, output: Json, model: string | null = null): Promise<string | null> {
  const { data } = await supabase
    .from("agent_runs")
    .insert({ company_id: o.companyId, agent, triggered_by: o.userId, range_key: o.range, data_through: o.ds.isSample ? null : dataThroughIso(o.ds), model, input_summary: { range: o.range, isSample: o.ds.isSample, totalDays: o.ds.totalDays }, output })
    .select("id")
    .single();
  return data?.id ?? null;
}

export async function storeFindings(supabase: Supa, o: Options, agent: SavedAgent, findings: Finding[], model: string | null = null): Promise<number> {
  const runId = await logRun(supabase, o, agent, { count: findings.length, findings: findings as unknown as Json }, model);
  // The newest run replaces the previous suggestions that nobody acted on. Approved and dismissed ones stay as history.
  await supabase.from("recommendations").update({ status: "superseded" }).eq("company_id", o.companyId).eq("agent", agent).eq("status", "pending");
  if (findings.length === 0) return 0;
  const { error } = await supabase.from("recommendations").insert(
    findings.map((f) => ({ company_id: o.companyId, run_id: runId, agent, kind: f.kind, subject: f.subject.slice(0, 300), body: f.body.slice(0, 2000), figures: f.figures as Json, status: "pending" })),
  );
  return error ? 0 : findings.length;
}

export async function storeAnomalies(supabase: Supa, o: Options): Promise<number> {
  const alerts = anomalyWatcher(o.ds);
  await logRun(supabase, o, "anomaly_watcher", { count: alerts.length, titles: alerts.map((a) => a.title) });
  if (alerts.length === 0) return 0;
  const { error } = await supabase.from("alerts").upsert(
    alerts.map((a) => ({ company_id: o.companyId, dedupe_key: a.dedupeKey, severity: a.severity, title: a.title, body: a.body, metric: a.metric, data_date: a.dataDate })),
    { onConflict: "company_id,dedupe_key", ignoreDuplicates: true },
  );
  return error ? 0 : alerts.length;
}

/** Runs every agent on real data and saves what they found. Nothing here touches an ad account. */
export async function runAllAgents(supabase: Supa, o: Options): Promise<{ recommendations: number; alerts: number }> {
  let recommendations = 0;
  // Sample numbers are never saved as advice. The other agents may still have real data to work with.
  if (!o.ds.isSample) {
    recommendations += await storeFindings(supabase, o, "budget_advisor", budgetAdvisor(o.ds, o.range));
    recommendations += await storeFindings(supabase, o, "ads_analyst", adsAnalyst(o.ds, o.range));
    recommendations += await storeFindings(supabase, o, "weekly_briefing", weeklyBriefing(o.ds));
  }
  for (const e of o.extra ?? []) recommendations += await storeFindings(supabase, o, e.agent, e.findings);
  const alerts = o.ds.isSample ? 0 : await storeAnomalies(supabase, o);
  return { recommendations, alerts };
}

/** Used after a scheduled sync: only the Anomaly Watcher runs automatically. */
export async function runAnomalyCheck(supabase: Supa, companyId: string): Promise<number> {
  const ds = await buildDataset(supabase, companyId);
  if (ds.isSample) return 0;
  return storeAnomalies(supabase, { companyId, userId: null, ds, range: "30d" });
}
