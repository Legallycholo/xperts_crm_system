import type { Metadata } from "next";
import { Play } from "lucide-react";
import { ActionBadge } from "@/components/action-badge";
import { Can } from "@/components/can";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { formatMultiple } from "@/lib/metrics";
import { AGENTS } from "@/lib/mock-data";
import { recommendations } from "@/lib/recommendations";

export const metadata: Metadata = { title: "AI Agents" };

export default function AgentsPage() {
  const recs = recommendations("30d");
  const sample = [recs[0], recs[recs.length - 1]];
  return (
    <>
      <PageHeader title="AI Agents" description="Agents read your data through read-only tools and recommend actions. Nothing changes until a person approves it." />
      <div role="note" className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5 text-sm text-brand-900">
        <strong className="font-semibold">Preview.</strong> Agents are not running yet. They arrive in Phase 3, after live data is connected. The example below uses simple rules on sample data to show the format.
      </div>

      <section aria-label="Agents" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {AGENTS.map((a) => (
          <Card key={a.id}>
            <CardBody className="flex h-full flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold">{a.name}</h2>
                <Badge tone="neutral">Not running</Badge>
              </div>
              <p className="text-sm text-ink-600">{a.job}</p>
              <p className="text-sm">
                <span className="font-medium text-ink-900">Produces: </span>
                <span className="text-ink-600">{a.output}</span>
              </p>
              <div className="mt-auto pt-1">
                <Can permission="agents:approve" fallback={<p className="text-sm text-ink-600">Your role can view results but not run agents.</p>}>
                  <Button variant="secondary" size="sm" disabled disabledReason="Agents run from Phase 3">
                    <Play className="size-4" aria-hidden="true" />
                    Run analysis
                  </Button>
                </Can>
              </div>
            </CardBody>
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader title="Example output: Budget Advisor" description="Every recommendation will cite its figures and show the date range and data freshness. A person approves before anything happens." />
        <CardBody>
          <ul className="divide-y divide-line">
            {sample.map((r) => (
              <li key={r.campaign.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <ActionBadge action={r.action} />
                  <div>
                    <p className="font-medium">{r.campaign.name}</p>
                    <p className="text-sm text-ink-600">
                      Return {formatMultiple(r.roas)} over the last 30 days. {r.reason}
                    </p>
                  </div>
                </div>
                <Can permission="agents:approve">
                  <Button size="sm" disabled disabledReason="Approvals are enabled in Phase 3">
                    Approve
                  </Button>
                </Can>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </>
  );
}
