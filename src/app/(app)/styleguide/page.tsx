import type { Metadata } from "next";
import { Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { KpiCard } from "@/components/ui/kpi-card";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";

export const metadata: Metadata = { title: "Style guide" };

const COLORS = [
  ["brand-600", "#1d4ed8", "Primary buttons, active nav"],
  ["brand-500", "#2563eb", "Hover, links"],
  ["brand-100", "#dbeafe", "Selected, chips"],
  ["brand-50", "#eff6ff", "Subtle fills, hover"],
  ["ink-900", "#0f172a", "Primary text"],
  ["ink-600", "#475569", "Secondary text"],
  ["line", "#e2e8f0", "Borders"],
  ["good", "#15803d", "Positive change"],
  ["bad", "#dc2626", "Negative, destructive"],
  ["warn", "#b45309", "Warnings"],
] as const;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-ink-600">{label}</h3>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

export default function StyleGuidePage() {
  return (
    <>
      <PageHeader title="Style guide" description="Every button and building block, in the blue and white theme. Use this page to check changes on a phone and a laptop." />

      <Card>
        <CardHeader title="Buttons" description="One primary button per screen. All are at least 44px tall on phones." />
        <CardBody className="space-y-5">
          <Row label="Primary">
            <Button>
              <Plus className="size-4" aria-hidden="true" />
              Add budget
            </Button>
            <Button disabled disabledReason="Example of a disabled button with a reason">
              Disabled
            </Button>
            <Button loading>Saving</Button>
          </Row>
          <Row label="Secondary">
            <Button variant="secondary">Export</Button>
            <Button variant="secondary" disabled disabledReason="Example reason">
              Disabled
            </Button>
          </Row>
          <Row label="Ghost (inline actions)">
            <Button variant="ghost">View all</Button>
            <Button variant="ghost" size="sm">
              Edit
            </Button>
          </Row>
          <Row label="Destructive (only inside a confirm dialog)">
            <Button variant="destructive">
              <Trash2 className="size-4" aria-hidden="true" />
              Disconnect account
            </Button>
          </Row>
          <Row label="Icon buttons">
            <Button variant="ghost" size="icon" aria-label="Refresh">
              <RefreshCw className="size-5" aria-hidden="true" />
            </Button>
            <Button variant="secondary" size="icon" aria-label="Add">
              <Plus className="size-5" aria-hidden="true" />
            </Button>
          </Row>
          <Row label="Ask AI">
            <Button>
              <Sparkles className="size-4" aria-hidden="true" />
              Ask AI
            </Button>
          </Row>
          <Row label="Link styled as a button">
            <ButtonLink href="/money" variant="secondary">
              Open budgets
            </ButtonLink>
          </Row>
          <Row label="Segmented control (date range, view switch)">
            <LinkSegmented
              label="Example"
              items={[
                { href: "/styleguide", label: "7D", active: false },
                { href: "/styleguide", label: "30D", active: true },
                { href: "/styleguide", label: "90D", active: false },
                { href: "/styleguide", label: "YTD", active: false },
              ]}
            />
          </Row>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Color" description="Blue and white. Green, red and amber appear only for status." />
        <CardBody>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {COLORS.map(([name, hex, use]) => (
              <li key={name} className="text-sm">
                <div className="h-12 rounded-lg border border-line" style={{ background: hex }} />
                <p className="mt-1.5 font-medium">{name}</p>
                <p className="text-xs text-ink-600">
                  {hex} · {use}
                </p>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Badges and progress" />
        <CardBody className="space-y-5">
          <Row label="Badges">
            <Badge>Neutral</Badge>
            <Badge tone="brand">Info</Badge>
            <Badge tone="good">On track</Badge>
            <Badge tone="warn">Over pace</Badge>
            <Badge tone="bad">Problem</Badge>
          </Row>
          <div className="max-w-sm space-y-3">
            <Progress value={45} label="Example 45 percent" />
            <Progress value={85} tone="warn" label="Example 85 percent" />
            <Progress value={100} tone="bad" label="Example 100 percent" />
          </div>
        </CardBody>
      </Card>

      <section aria-label="Key number cards" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Revenue" value="$48,200" delta={0.124} />
        <KpiCard label="Ad spend" value="$12,900" delta={0.08} lowerIsBetter />
        <KpiCard label="Cost per click" value="$1.42" delta={-0.06} lowerIsBetter />
        <KpiCard label="Conversions" value="312" delta={null} />
      </section>
    </>
  );
}
