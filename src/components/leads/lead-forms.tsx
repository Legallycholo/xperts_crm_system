"use client";

import { saveConversionAction } from "@/app/(app)/marketing/actions";
import { FormSheet } from "@/components/forms/form-sheet";
import { SelectField, TextField } from "@/components/forms/fields";
import { LEAD_KINDS } from "@/lib/leads/kinds";

export function EditConversionButton({ action }: { action: { id: string; name: string; label: string; kind: string; counts_as_lead: boolean } }) {
  return (
    <FormSheet action={saveConversionAction} title={action.name} submitLabel="Save" triggerVariant="ghost" triggerLabel={`Edit ${action.label}`} trigger="Edit">
      <input type="hidden" name="id" value={action.id} />
      <TextField id={`conv-label-${action.id}`} name="label" label="Name to show" defaultValue={action.label} required maxLength={120} />
      <SelectField id={`conv-kind-${action.id}`} name="kind" label="What is it?" defaultValue={action.kind}>
        {LEAD_KINDS.map((k) => (
          <option key={k.value} value={k.value}>
            {k.label}
          </option>
        ))}
      </SelectField>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-ink-900">
        <input type="checkbox" name="counts" defaultChecked={action.counts_as_lead} className="size-5 accent-brand-600" />
        Count this as a lead
      </label>
    </FormSheet>
  );
}
