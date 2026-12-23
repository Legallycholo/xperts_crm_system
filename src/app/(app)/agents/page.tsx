import type { Metadata } from "next";
import { DecideButtons, DismissAlertButton, RunAnalysisForm } from "@/components/agents/agent-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SampleBanner } from "@/components/ui/sample-banner";
import { adsAnalyst } from "@/lib/agents/ads-analyst";
import { budgetAdvisor } from "@/lib/agents/budget-advisor";
import { creativeAnalyst } from "@/lib/agents/advisors";
import { aiBudget } from "@/lib/agents/budget";
import { AGENT_CATALOG } from "@/lib/agents/catalog";
import { weeklyBriefing } from "@/lib/agents/weekly-briefing";
import { canWrite, requireSession } from "@/lib/auth/guard";
import { dataThrough, dataThroughIso } from "@/lib/data/compute";
import { getDataset } from "@/lib/data/load";
import { parseRange } from "@/lib/data/ranges";
import { hasAiKey } from "@/lib/env";
import { loadFacebook } from "@/lib/facebook/load";
import { formatCurrencyCents } from "@/lib/metrics";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "AI Agents" };

const KIND_TONE = { increase: "good", reduce: "bad", hold: "neutral", finding: "brand", segment: "brand", briefing: "neutral", plan: "brand" } as const;
const KIND_LABEL = { increase: "Increase", reduce: "Reduce", hold: "Hold", finding: "Finding", segment: "Segment", briefing: "Briefing", plan: "Plan" } as const;
const SEVERITY_TONE = { critical: "bad", warning: "warn", info: "neutral" } as const;
const agentName = (id: string) => AGENT_CATALOG.find((a) => a.id === id)?.name ?? id;
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

type Rec = { id: string; agent: string; kind: string; subject: string; body: string; status?: string; decided_at?: string | null };

function RecList({ items, writer, preview }: { items: Rec[]; writer: boolean; preview?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((r) => (
        <li key={r.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:flex-1">
            <Badge tone={KIND_TONE[r.kind as keyof typeof KIND_TONE] ?? "neutral"}>{KIND_LABEL[r.kind as keyof typeof KIND_LABEL] ?? r.kind}</Badge>
            <div>
              <p className="font-medium text-ink-900">{r.subject}</p>
              <p className="text-sm text-ink-600">{r.body}</p>
              <p className="mt-0.5 text-xs text-ink-600">From the {agentName(r.agent)}</p>
            </div>
          </div>
          {!preview && writer && <DecideButtons id={r.id} subject={r.subject} />}
        </li>
      ))}
    </ul>
  );
}

export default async function AgentsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = parseRange((await searchParams).range);
  const session = await requireSession();
  const writer = canWrite(session);
  const ds = await getDataset();
  const supabase = await createClient();

  const [pendingRes, decidedRes, alertRes, runRes, budget, fb] = await Promise.all([
    supabase.from("recommendations").select("id, agent, kind, subject, body, status, decided_at, created_at").eq("company_id", session.companyId).eq("status", "pending").order("created_at", { ascending: false }).limit(50),
    supabase.from("recommendations").select("id, agent, kind, subject, body, status, decided_at").eq("company_id", session.companyId).in("status", ["approved", "dismissed"]).order("decided_at", { ascending: false }).limit(10),
    supabase.from("alerts").select("id, severity, title, body, data_date, created_at").eq("company_id", session.companyId).is("dismissed_at", null).order("created_at", { ascending: false }).limit(20),
    supabase.from("agent_runs").select("agent, created_at, data_through").eq("company_id", session.companyId).neq("agent", "ask_ai").order("created_at", { ascending: false }).limit(60),
    aiBudget(supabase, session.companyId),
    ds.isSample ? loadFacebook(supabase, session.companyId, range) : null,
  ]);

  const pending = pendingRes.data ?? [];
  const briefing = pending.filter((r) => r.agent === "weekly_briefing");
  const actionable = pending.filter((r) => r.agent !== "weekly_briefing");
  const decided = decidedRes.data ?? [];
  const alerts = alertRes.data ?? [];
  const lastRun = new Map<string, { at: string; through: string | null }>();
  for (const r of runRes.data ?? []) if (!lastRun.has(r.agent)) lastRun.set(r.agent, { at: r.created_at, through: r.data_through });
  const latest = runRes.data?.[0];

  // Sample mode shows what the output looks like, computed on the sample numbers and never saved.
  const sampleOnly = ds.isSample && pending.length === 0;
  const preview: Rec[] = sampleOnly
    ? [
        ...budgetAdvisor(ds, range).slice(0, 2).map((f, i) => ({ id: `pv-b${i}`, agent: "budget_advisor", kind: f.kind, subject: f.subject, body: f.body })),
        ...adsAnalyst(ds, range).slice(0, 1).map((f, i) => ({ id: `pv-a${i}`, agent: "ads_analyst", kind: f.kind, subject: f.subject, body: f.body })),
        ...(fb?.isSample ? creativeAnalyst(fb.ads, "last 30 days").slice(0, 2) : []).map((f, i) => ({ id: `pv-c${i}`, agent: "creative_analyst", kind: f.kind, subject: f.subject, body: f.body })),
        ...weeklyBriefing(ds).slice(0, 1).map((f, i) => ({ id: `pv-w${i}`, agent: "weekly_briefing", kind: f.kind, subject: f.subject, body: f.body })),
      ]
    : [];

  return (
    <>
      <PageHeader title="AI Agents" description="Agents read your numbers through read-only tools and suggest actions. Nothing changes in an ad account unless a person makes the change." />
      {ds.isSample && <SampleBanner dataThrough={dataThrough(ds)} />}

      <Card>
        <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <p className="font-semibold text-ink-900">{latest ? `Last analysis ${when(latest.created_at)}` : "No analysis has run yet"}</p>
            <p className="text-sm text-ink-600">
              {ds.isSample ? "" : `Reading data through ${dataThroughIso(ds)}. `}Approving a suggestion records your decision here. It does not change your ad accounts.
            </p>
            <p className="text-sm text-ink-600">{!hasAiKey() ? "Built-in rules only. Add an Anthropic key to get Claude answers." : budget.cap === 0 ? "Claude is turned off in Settings. Built-in rules answer instead." : `Claude used about ${formatCurrencyCents(budget.spent)} of the ${formatCurrencyCents(budget.cap)} limit this month.`}</p>
          </div>
          {writer ? <RunAnalysisForm range={range} /> : <p className="text-sm text-ink-600">Your role can read results but not run agents.</p>}
        </CardBody>
      </Card>

      {alerts.length > 0 && (
        <Card>
          <CardHeader title="Alerts" description="Raised by the Anomaly Watcher after each data sync." />
          <CardBody>
            <ul className="divide-y divide-line">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <Badge tone={SEVERITY_TONE[a.severity as keyof typeof SEVERITY_TONE] ?? "neutral"}>{a.severity}</Badge>
                    <div>
                      <p className="font-medium text-ink-900">{a.title}</p>
                      <p className="text-sm text-ink-600">{a.body}</p>
                    </div>
                  </div>
                  {writer && <DismissAlertButton id={a.id} title={a.title} />}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      {briefing.length > 0 && (
        <Card>
          <CardHeader title="Weekly briefing" description="This week against last week." />
          <CardBody className="space-y-2">
            {briefing.map((b) => (
              <div key={b.id}>
                <p className="font-medium text-ink-900">{b.subject}</p>
                <p className="whitespace-pre-line text-sm text-ink-600">{b.body}</p>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Suggestions waiting for a decision" description={sampleOnly ? "Preview computed on sample data. Not saved." : "Each one cites its figures. Newer analyses replace undecided suggestions."} />
        <CardBody>
          {sampleOnly ? (
            <RecList items={preview} writer={false} preview />
          ) : actionable.length === 0 ? (
            <EmptyState title="Nothing waiting">{latest ? "The last analysis found nothing that needs a decision." : "Run an analysis to get suggestions."}</EmptyState>
          ) : (
            <RecList items={actionable} writer={writer} />
          )}
        </CardBody>
      </Card>

      {decided.length > 0 && (
        <Card>
          <CardHeader title="Recent decisions" />
          <CardBody>
            <ul className="divide-y divide-line">
              {decided.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div>
                    <p className="font-medium text-ink-900">{r.subject}</p>
                    <p className="text-xs text-ink-600">{agentName(r.agent)}{r.decided_at ? `, ${when(r.decided_at)}` : ""}</p>
                  </div>
                  <Badge tone={r.status === "approved" ? "good" : "neutral"}>{r.status === "approved" ? "Approved" : "Dismissed"}</Badge>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      <section aria-label="Agents" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {AGENT_CATALOG.map((a) => {
          const run = lastRun.get(a.id);
          return (
            <Card key={a.id}>
              <CardBody className="flex h-full flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold">{a.name}</h2>
                  <Badge tone={run ? "good" : "neutral"}>{run ? "Ran" : "Not run yet"}</Badge>
                </div>
                <p className="text-sm text-ink-600">{a.job}</p>
                <p className="text-sm">
                  <span className="font-medium text-ink-900">Produces: </span>
                  <span className="text-ink-600">{a.output}</span>
                </p>
                <p className="mt-auto pt-1 text-xs text-ink-600">{run ? `Last run ${when(run.at)}${run.through ? `, data through ${run.through}` : ""}` : a.automatic ? "Runs after each sync" : "Runs when you press Run analysis"}</p>
              </CardBody>
            </Card>
          );
        })}
      </section>
    </>
  );
}
