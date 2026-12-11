"use client";

import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { can } from "@/lib/auth/roles";
import { useRole } from "@/components/session-provider";
import { formatCurrency } from "@/lib/metrics";
import type { Contact, Stage } from "@/lib/mock-data";

const STAGE_TONE: Record<Stage, "brand" | "good" | "warn" | "neutral"> = { Lead: "neutral", Qualified: "brand", Customer: "good", "At risk": "warn" };

function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  return `${user[0]}${"*".repeat(Math.max(user.length - 1, 3))}@${domain}`;
}

export function ContactsTable({ contacts }: { contacts: Contact[] }) {
  const role = useRole();
  const showPii = can(role, "contacts:view-pii");
  return (
    <>
      {!showPii && <p className="px-4 pb-2 text-sm text-ink-600 md:px-5">Contact emails are masked for the Viewer role.</p>}
      <DataTable
        caption="Contacts"
        rows={contacts}
        rowKey={(r) => r.id}
        columns={[
          { header: "Name", primary: true, cell: (r) => r.name },
          { header: "Email", cell: (r) => (showPii ? r.email : maskEmail(r.email)) },
          { header: "Source", cell: (r) => r.source },
          { header: "Stage", cell: (r) => <Badge tone={STAGE_TONE[r.stage]}>{r.stage}</Badge> },
          { header: "Lifetime value", align: "right", cell: (r) => formatCurrency(r.value) },
          { header: "Last activity", align: "right", cell: (r) => r.lastActivity },
        ]}
      />
    </>
  );
}
