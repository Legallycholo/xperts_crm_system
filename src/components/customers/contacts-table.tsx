"use client";

import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { useRole } from "@/components/session-provider";
import { can } from "@/lib/auth/roles";
import { formatCurrency } from "@/lib/metrics";
import { stageLabel, type CrmContact, type Stage } from "@/lib/crm/types";
import { DeleteContactButton, EditContactButton, LogActivityButton } from "./crm-forms";

const STAGE_TONE: Record<Stage, "brand" | "good" | "warn" | "neutral"> = { lead: "neutral", qualified: "brand", customer: "good", at_risk: "warn" };

const lastActivity = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "None yet");

export function ContactsTable({ contacts, readOnly }: { contacts: CrmContact[]; readOnly?: boolean }) {
  const role = useRole();
  const showPii = can(role, "contacts:view-pii");
  const canEdit = can(role, "budgets:edit") && !readOnly;
  const display = (c: CrmContact) => c.name ?? `Contact ${c.id.slice(0, 6).toUpperCase()}`;

  return (
    <>
      {!showPii && <p className="px-4 pb-2 text-sm text-ink-600 md:px-5">Names, emails and phone numbers are hidden for the Viewer role. The database does not send them to your account.</p>}
      <DataTable
        caption="Contacts"
        rows={contacts}
        rowKey={(r) => r.id}
        columns={[
          {
            header: "Name",
            primary: true,
            cell: (r) => (
              <>
                {display(r)}
                {r.message && <span className="mt-0.5 line-clamp-2 block max-w-xs text-xs font-normal text-ink-600">{r.message}</span>}
              </>
            ),
          },
          ...(showPii ? [{ header: "Email", cell: (r: CrmContact) => r.email ?? "-" }, { header: "Phone", cell: (r: CrmContact) => (r.phone ? <a href={`tel:${r.phone.replace(/[^+\d]/g, "")}`} className="text-brand-700 underline underline-offset-2">{r.phone}</a> : "-") }] : []),
          { header: "Source", cell: (r) => r.source },
          { header: "Stage", cell: (r) => <Badge tone={STAGE_TONE[r.stage]}>{stageLabel(r.stage)}</Badge> },
          { header: "Lifetime value", align: "right", cell: (r) => formatCurrency(r.lifetimeValue) },
          { header: "Last activity", align: "right", cell: (r) => lastActivity(r.lastActivityAt) },
          ...(canEdit
            ? [
                {
                  header: "",
                  align: "right" as const,
                  cell: (r: CrmContact) => (
                    <div className="flex flex-wrap justify-end gap-1">
                      <LogActivityButton id={r.id} label={display(r)} />
                      <EditContactButton contact={r} label={display(r)} />
                      <DeleteContactButton id={r.id} label={display(r)} />
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
    </>
  );
}
