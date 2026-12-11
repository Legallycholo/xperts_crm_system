import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { ContactsTable } from "@/components/customers/contacts-table";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SampleBanner } from "@/components/ui/sample-banner";
import { formatNumber } from "@/lib/metrics";
import { CONTACTS, SEGMENTS } from "@/lib/mock-data";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage() {
  return (
    <>
      <PageHeader
        title="Customers"
        description="Who your customers are, where they came from and who needs attention."
        actions={
          <Button disabledReason="Creating segments is available in Phase 4" disabled>
            <Plus className="size-4" aria-hidden="true" />
            Create segment
          </Button>
        }
      />
      <SampleBanner />

      <section aria-label="Segments" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {SEGMENTS.map((s) => (
          <Card key={s.name}>
            <CardBody>
              <p className="tabular text-2xl font-bold">{formatNumber(s.count)}</p>
              <h2 className="mt-1 font-semibold text-ink-900">{s.name}</h2>
              <p className="mt-1 text-sm text-ink-600">{s.rule}</p>
            </CardBody>
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader title="Contacts" description="Sample people with fictional details." />
        <div className="mt-3 pb-1">
          <ContactsTable contacts={CONTACTS} />
        </div>
      </Card>
    </>
  );
}
