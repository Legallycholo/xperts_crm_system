"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { askClaude, claudeModel } from "@/lib/agents/claude";
import { ruleAnswer } from "@/lib/agents/answer";
import { runAllAgents } from "@/lib/agents/run";
import { NOT_ALLOWED_WRITE, canWrite, requireSession } from "@/lib/auth/guard";
import { dataThroughIso } from "@/lib/data/compute";
import { getDataset } from "@/lib/data/load";
import { parseRange } from "@/lib/data/ranges";
import { hasAiKey } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validate";
import { buildCrmFindings } from "@/lib/crm/findings";

export async function runAnalysis(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const range = parseRange(String(formData.get("range") ?? ""));
  const ds = await getDataset();
  if (ds.isSample) return { error: "Agents analyze your real numbers. Connect Google or import a report first." };

  const supabase = await createClient();
  const crm = await buildCrmFindings(supabase, session.companyId);
  const result = await runAllAgents(supabase, { companyId: session.companyId, userId: session.userId, ds, range, extra: [{ agent: "crm_segmenter", findings: crm }] });
  revalidatePath("/agents");
  revalidatePath("/", "layout");
  return { ok: true, message: `Analysis finished: ${result.recommendations} suggestion${result.recommendations === 1 ? "" : "s"} and ${result.alerts} alert${result.alerts === 1 ? "" : "s"} (data through ${dataThroughIso(ds)}).` };
}

export async function decideRecommendation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  const decision = formData.get("decision");
  if (!isUuid(id) || (decision !== "approved" && decision !== "dismissed")) return { error: "That suggestion could not be updated." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recommendations")
    .update({ status: decision, decided_by: session.userId, decided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("company_id", session.companyId)
    .eq("status", "pending")
    .select("id");
  if (error) return error.code === "42501" ? NOT_ALLOWED_WRITE : { error: "We could not save that. Please try again." };
  if (!data?.length) return { error: "That suggestion was already handled or replaced by a newer analysis." };
  revalidatePath("/agents");
  return { ok: true };
}

export async function dismissAlert(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return { error: "That alert could not be updated." };
  const supabase = await createClient();
  const { error } = await supabase.from("alerts").update({ dismissed_at: new Date().toISOString(), dismissed_by: session.userId }).eq("id", id).eq("company_id", session.companyId);
  if (error) return { error: "We could not dismiss that alert." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export type AskResult = { answer: string; source: "claude" | "rules" } | { error: string };

const MAX_QUESTION = 500;
const MAX_PER_MINUTE = 8;

/** Ask AI. Any member may ask. Every question and answer is logged against the person who asked. */
export async function askAi(question: string, rangeValue: string): Promise<AskResult> {
  const session = await requireSession();
  const q = String(question ?? "").trim().slice(0, MAX_QUESTION);
  if (!q) return { error: "Type a question first." };
  const range = parseRange(rangeValue);

  const supabase = await createClient();
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await supabase.from("agent_runs").select("id", { count: "exact", head: true }).eq("triggered_by", session.userId).eq("agent", "ask_ai").gte("created_at", since);
  if ((count ?? 0) >= MAX_PER_MINUTE) return { error: "That is a lot of questions at once. Wait a minute and try again." };

  const ds = await getDataset();
  let answer: string;
  let source: "claude" | "rules" = "rules";
  let model: string | null = null;
  if (hasAiKey()) {
    try {
      answer = await askClaude(q, ds);
      source = "claude";
      model = claudeModel();
    } catch {
      answer = ruleAnswer(q, ds, range);
    }
  } else {
    answer = ruleAnswer(q, ds, range);
  }

  await supabase.from("agent_runs").insert({
    company_id: session.companyId,
    agent: "ask_ai",
    triggered_by: session.userId,
    range_key: range,
    data_through: dataThroughIso(ds),
    model,
    input_summary: { question: q, isSample: ds.isSample },
    output: { answer: answer.slice(0, 4000), source },
  });
  return { answer, source };
}

export type RecentQuestion = { id: string; question: string; answer: string; source: "claude" | "rules"; askedAt: string };

/** The signed-in person's own last few Ask AI questions, for the drawer. Never other people's. */
export async function recentQuestions(): Promise<RecentQuestion[]> {
  const session = await requireSession();
  const supabase = await createClient();
  const { data } = await supabase
    .from("agent_runs")
    .select("id, input_summary, output, created_at")
    .eq("company_id", session.companyId)
    .eq("agent", "ask_ai")
    .eq("triggered_by", session.userId)
    .order("created_at", { ascending: false })
    .limit(6);
  return (data ?? []).flatMap((row) => {
    const input = row.input_summary as { question?: unknown } | null;
    const output = row.output as { answer?: unknown; source?: unknown } | null;
    if (typeof input?.question !== "string" || typeof output?.answer !== "string") return [];
    return [{ id: row.id, question: input.question, answer: output.answer, source: output.source === "claude" ? "claude" : "rules", askedAt: row.created_at }];
  });
}
