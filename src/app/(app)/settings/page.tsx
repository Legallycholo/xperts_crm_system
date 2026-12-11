import type { Metadata } from "next";
import { RolePreview } from "@/components/settings/role-preview";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Company, team and preferences." />
      <RolePreview />
      <Card>
        <CardHeader title="Company" />
        <CardBody>
          <dl className="grid gap-4 sm:grid-cols-3">
            {[
              ["Company", "Xperts (sample)"],
              ["Currency", "US dollar"],
              ["Time zone", "Set when Google accounts connect"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-ink-600">{k}</dt>
                <dd className="mt-0.5 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>
    </>
  );
}
