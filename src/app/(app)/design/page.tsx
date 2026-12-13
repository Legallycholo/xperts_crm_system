import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { MotionLab } from "@/components/design/motion-lab";
import { Badge, PlatformBadge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { KpiCard } from "@/components/ui/kpi-card";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { requireSession } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Design system" };

const BRAND = [
  ["brand-600", "#1d4ed8", "Primary buttons, links"],
  ["brand-500", "#2563eb", "Hover, charts"],
  ["brand-100", "#dbeafe", "Selected, chips"],
  ["ink-900", "#0f172a", "Primary text"],
  ["ink-600", "#475569", "Secondary text"],
  ["good", "#15803d", "Positive change"],
  ["bad", "#dc2626", "Negative, destructive"],
  ["warn", "#b45309", "Warnings"],
] as const;

const ACCENTS = [
  ["Home", "#2563eb", "#1d4ed8"],
  ["Ads", "#4f46e5", "#4338ca"],
  ["Money", "#059669", "#047857"],
  ["Customers", "#0891b2", "#0e7490"],
  ["AI", "#7c3aed", "#6d28d9"],
] as const;

const SHADOWS = [
  ["soft", "Cards at rest"],
  ["lift", "Cards under the mouse"],
  ["float", "Floating bars and sheets"],
  ["glow", "Ask AI"],
] as const;

const MOTION = [
  ["120 ms", "Presses, colour changes"],
  ["200 ms", "Small fades, chips"],
  ["320 ms", "Sheets, drawer, page moves"],
  ["500 ms", "Icon moves, reveals"],
  ["700 ms", "Fresh-wash signature"],
  ["Spring", "Tab indicator, odometer (8% overshoot)"],
  ["Bounce", "Icon pops, toasts (20% overshoot)"],
] as const;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-ink-600">{label}</h3>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

/** Living style guide: every token and building block in one place. Owners only. */
export default async function DesignPage() {
  const session = await requireSession();
  if (session.role !== "owner") redirect("/");

  return (
    <>
      <PageHeader title="Design system" description='"Clear water glass": frosted glass over soft moving light, solid white where numbers live. Check changes here on a phone and a laptop.' />

      <Card>
        <CardHeader title="Color" description="Blue and white first. Each section has its own accent; status colors only for status." />
        <CardBody className="space-y-6">
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {BRAND.map(([name, hex, use]) => (
              <li key={name} className="text-sm">
                <div className="h-12 rounded-xl shadow-[inset_0_0_0_1px_rgb(15_23_42/0.06)]" style={{ background: hex }} />
                <p className="mt-1.5 font-medium">{name}</p>
                <p className="text-xs text-ink-600">
                  {hex} · {use}
                </p>
              </li>
            ))}
          </ul>
          <div>
            <h3 className="mb-2 text-sm font-medium text-ink-600">Section accents (icon color, and a darker shade for text)</h3>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {ACCENTS.map(([name, accent, ink]) => (
                <li key={name} className="text-sm">
                  <div className="flex h-12 overflow-hidden rounded-xl">
                    <span className="flex-1" style={{ background: accent }} />
                    <span className="w-1/3" style={{ background: ink }} />
                  </div>
                  <p className="mt-1.5 font-medium">{name}</p>
                  <p className="text-xs text-ink-600">
                    {accent} / {ink}
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <Row label="Source badges">
            <PlatformBadge platform="google" />
            <PlatformBadge platform="facebook" />
            <PlatformBadge platform="stripe" />
            <PlatformBadge platform="manual" />
          </Row>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Glass levels" description="Glass for navigation and small tiles; near-solid white for tables and charts." />
        <CardBody>
          <div className="grid gap-3 rounded-2xl bg-[radial-gradient(circle_at_20%_20%,#93c5fd,transparent_55%),radial-gradient(circle_at_80%_80%,#c4b5fd,transparent_55%),#eef4ff] p-4 md:grid-cols-4">
            {[
              ["glass-1", "Tiles"],
              ["glass-2", "Floating bars"],
              ["glass-3", "Sheets, drawer"],
              ["surface", "Data"],
            ].map(([cls, use]) => (
              <div key={cls} className={`${cls} rounded-2xl p-4`}>
                <p className="font-semibold">{cls}</p>
                <p className="text-sm text-ink-600">{use}</p>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Depth and shape" description="Soft, layered, blue-tinted shadows. Rounded 8 / 12 / 16 / 24 / pill." />
          <CardBody className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              {SHADOWS.map(([name, use]) => (
                <div key={name} className="rounded-2xl bg-white p-4" style={{ boxShadow: `var(--shadow-${name})` }}>
                  <p className="font-medium">{name}</p>
                  <p className="text-xs text-ink-600">{use}</p>
                </div>
              ))}
            </div>
            <div className="flex items-end gap-3">
              {["rounded-lg", "rounded-xl", "rounded-2xl", "rounded-3xl", "rounded-full"].map((r) => (
                <div key={r} className={`${r} size-12 bg-brand-100 ring-1 ring-brand-200`} title={r} />
              ))}
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Type" description="Inter. Numbers always use even-width digits so columns line up." />
          <CardBody className="space-y-2">
            <p className="text-[2rem] leading-tight font-bold tracking-tight">Page title</p>
            <p className="text-lg font-semibold tracking-tight">Sheet title</p>
            <p className="text-base font-semibold tracking-tight">Card title</p>
            <p className="text-sm">Body text for descriptions and table cells.</p>
            <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Group label</p>
            <p className="tabular text-2xl font-bold">$12,480.00 · 3.42x · 18.5%</p>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Motion" description="Animate position, size and opacity only. Nothing waits on an animation. Reduce motion turns slides into fades." />
        <CardBody className="space-y-5">
          <ul className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
            {MOTION.map(([t, use]) => (
              <li key={t} className="rounded-xl bg-brand-50/70 px-3 py-2">
                <p className="font-semibold">{t}</p>
                <p className="text-xs text-ink-600">{use}</p>
              </li>
            ))}
          </ul>
          <MotionLab />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Buttons and controls" description="One primary button per screen. Everything is at least 44 px tall on phones." />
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
          <Row label="Secondary, ghost, destructive">
            <Button variant="secondary">Export</Button>
            <Button variant="ghost">View all</Button>
            <Button variant="destructive">
              <Trash2 className="size-4" aria-hidden="true" />
              Disconnect
            </Button>
          </Row>
          <Row label="Ask AI and icons">
            <Button variant="ai">
              <Sparkles className="size-4" aria-hidden="true" />
              Ask AI
            </Button>
            <Button variant="ghost" size="icon" aria-label="Refresh">
              <RefreshCw className="size-5" aria-hidden="true" />
            </Button>
            <ButtonLink href="/money" variant="secondary">
              Open budgets
            </ButtonLink>
          </Row>
          <Row label="Segmented control with liquid indicator">
            <LinkSegmented
              label="Example"
              items={[
                { href: "/design", label: "7D", active: false },
                { href: "/design", label: "30D", active: true },
                { href: "/design", label: "90D", active: false },
                { href: "/design", label: "YTD", active: false },
              ]}
            />
          </Row>
          <Row label="Badges">
            <Badge>Neutral</Badge>
            <Badge tone="brand">Info</Badge>
            <Badge tone="good">On track</Badge>
            <Badge tone="warn">Over pace</Badge>
            <Badge tone="bad">Problem</Badge>
            <Badge tone="ai">Answered by Claude</Badge>
          </Row>
          <div className="max-w-sm space-y-3">
            <Progress value={45} label="Example 45 percent" />
            <Progress value={85} tone="warn" label="Example 85 percent" />
            <Progress value={100} tone="bad" label="Example 100 percent" />
          </div>
        </CardBody>
      </Card>

      <section aria-label="Key number cards" tabIndex={0} className="kpi-row grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Revenue" value="$48,200" delta={0.124} />
        <KpiCard label="Ad spend" value="$12,900" delta={0.08} lowerIsBetter />
        <KpiCard label="Cost per lead" value="$41.20" delta={-0.06} lowerIsBetter />
        <KpiCard label="Leads" value="312" delta={null} />
      </section>
    </>
  );
}
