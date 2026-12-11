import type { Metadata } from "next";
import { Plug } from "lucide-react";
import { Can } from "@/components/can";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { INTEGRATIONS } from "@/lib/mock-data";

export const metadata: Metadata = { title: "Integrations" };

export default function IntegrationsPage() {
  return (
    <>
      <PageHeader title="Integrations" description="Connect the accounts that feed your dashboards. We only ask for read-only access." />
      <section aria-label="Integrations" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {INTEGRATIONS.map((i) => (
          <Card key={i.id}>
            <CardBody className="flex h-full flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                    <Plug className="size-5" aria-hidden="true" />
                  </span>
                  <h2 className="text-base font-semibold">{i.name}</h2>
                </div>
                <Badge tone="neutral">Not connected</Badge>
              </div>
              <p className="text-sm text-ink-600">{i.detail}</p>
              <p className="text-xs text-ink-600">Access: {i.scope}</p>
              <div className="mt-auto pt-1">
                <Can permission="integrations:manage" fallback={<p className="text-sm text-ink-600">Only an Owner can connect accounts.</p>}>
                  <Button disabled disabledReason="Live connections are built in Phase 2">
                    Connect
                  </Button>
                </Can>
              </div>
            </CardBody>
          </Card>
        ))}
      </section>
    </>
  );
}
