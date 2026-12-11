"use client";

import { useActionState, useState } from "react";
import { Pencil, Plus, Trash2, Upload, Sparkles, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { FormSheet } from "@/components/forms/form-sheet";
import { INPUT, Notice, SelectField, TextField } from "@/components/forms/fields";
import { ImportForm } from "@/components/integrations/import-form";
import { addContact, addDeal, createSegment, createSegmentFromSuggestion, deleteContact, deleteDeal, deleteSegment, logActivity, updateContact, updateDealStage } from "@/app/(app)/customers/actions";
import { INITIAL_STATE } from "@/lib/action-state";
import { FIELDS, OP_LABEL, opsFor, type Field } from "@/lib/crm/segments";
import { DEAL_STAGES, EVENT_TYPES, STAGES, type CrmContact } from "@/lib/crm/types";

const StageOptions = () => (
  <>
    {STAGES.map((s) => (
      <option key={s.value} value={s.value}>
        {s.label}
      </option>
    ))}
  </>
);

export function AddContactButton() {
  return (
    <FormSheet action={addContact} title="Add a contact" submitLabel="Save contact" triggerVariant="primary" triggerSize="md" trigger={<><Plus className="size-4" aria-hidden="true" />Add contact</>}>
      <TextField id="contact-name" name="name" label="Name" required maxLength={200} />
      <TextField id="contact-email" name="email" type="email" inputMode="email" label="Email (optional)" maxLength={320} />
      <TextField id="contact-phone" name="phone" type="tel" label="Phone (optional)" maxLength={40} />
      <TextField id="contact-source" name="source" label="Source" hint="Where they came from, for example google / cpc." defaultValue="(direct) / (none)" maxLength={200} />
      <SelectField id="contact-stage" name="stage" label="Stage" defaultValue="lead">
        <StageOptions />
      </SelectField>
      <TextField id="contact-value" name="value" inputMode="decimal" label="Lifetime value (USD, optional)" />
    </FormSheet>
  );
}

export function EditContactButton({ contact, label }: { contact: CrmContact; label: string }) {
  return (
    <FormSheet action={updateContact} title={`Edit ${label}`} submitLabel="Save changes" triggerVariant="ghost" triggerLabel={`Edit ${label}`} trigger={<Pencil className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={contact.id} />
      <TextField id={`edit-source-${contact.id}`} name="source" label="Source" defaultValue={contact.source} maxLength={200} />
      <SelectField id={`edit-stage-${contact.id}`} name="stage" label="Stage" defaultValue={contact.stage}>
        <StageOptions />
      </SelectField>
      <TextField id={`edit-value-${contact.id}`} name="value" inputMode="decimal" label="Lifetime value (USD)" defaultValue={String(contact.lifetimeValue)} required />
    </FormSheet>
  );
}

export function LogActivityButton({ id, label }: { id: string; label: string }) {
  return (
    <FormSheet action={logActivity} title={`Log activity for ${label}`} submitLabel="Save activity" triggerVariant="ghost" triggerLabel={`Log activity for ${label}`} trigger={<Activity className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <SelectField id={`activity-type-${id}`} name="event_type" label="What happened?" defaultValue="visit">
        {EVENT_TYPES.map((e) => (
          <option key={e.value} value={e.value}>
            {e.label}
          </option>
        ))}
      </SelectField>
      <TextField id={`activity-value-${id}`} name="value" inputMode="decimal" label="Order value (USD, only for orders)" />
      <TextField id={`activity-note-${id}`} name="note" label="Note (optional)" maxLength={500} />
    </FormSheet>
  );
}

export function DeleteContactButton({ id, label }: { id: string; label: string }) {
  return (
    <FormSheet action={deleteContact} title={`Delete ${label}?`} submitLabel="Delete contact" destructive triggerVariant="ghost" triggerLabel={`Delete ${label}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">Their details, activity and deals link are removed. This cannot be undone.</p>
    </FormSheet>
  );
}

export function ImportContactsButton({ options }: { options: { kind: string; label: string; hint: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="md" onClick={() => setOpen(true)}>
        <Upload className="size-4" aria-hidden="true" />
        Import contacts
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Import contacts from a file" panel>
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:p-5">
          <ImportForm options={options} />
        </div>
      </Sheet>
    </>
  );
}

function ConditionRow({ index }: { index: number }) {
  const [field, setField] = useState<Field>(index === 0 ? "stage" : "ad_clicks_30d");
  const def = FIELDS.find((f) => f.value === field)!;
  const ops = opsFor(field);
  return (
    <fieldset className="space-y-2 rounded-lg border border-line p-3">
      <legend className="px-1 text-sm font-medium text-ink-900">Condition {index + 1}{index > 0 ? " (optional)" : ""}</legend>
      <select aria-label={`Condition ${index + 1} field`} name={`field_${index}`} value={field} onChange={(e) => setField(e.target.value as Field)} className={INPUT}>
        {FIELDS.map((f) => (
          <option key={f.value} value={f.value}>
            {f.label}
          </option>
        ))}
      </select>
      <select aria-label={`Condition ${index + 1} operator`} name={`op_${index}`} key={field} defaultValue={ops[0]} className={INPUT}>
        {ops.map((o) => (
          <option key={o} value={o}>
            {OP_LABEL[o]}
          </option>
        ))}
      </select>
      {def.kind === "stage" ? (
        <select aria-label={`Condition ${index + 1} value`} name={`value_${index}`} key="stage-value" defaultValue="customer" className={INPUT}>
          <StageOptions />
        </select>
      ) : (
        <input aria-label={`Condition ${index + 1} value`} name={`value_${index}`} key={`v-${def.kind}`} inputMode={def.kind === "number" ? "decimal" : "text"} placeholder={def.kind === "number" ? "A number" : "Text to match"} className={INPUT} required={index === 0} />
      )}
    </fieldset>
  );
}

export function NewSegmentButton() {
  return (
    <FormSheet action={createSegment} title="Create a segment" submitLabel="Create segment" triggerVariant="primary" triggerSize="md" trigger={<><Plus className="size-4" aria-hidden="true" />Create segment</>}>
      <TextField id="segment-name" name="name" label="Segment name" required maxLength={120} />
      <TextField id="segment-description" name="description" label="Description (optional)" maxLength={300} />
      <p className="text-sm text-ink-600">People who match every condition are in the segment. Membership updates by itself as their activity changes.</p>
      <ConditionRow index={0} />
      <ConditionRow index={1} />
      <ConditionRow index={2} />
    </FormSheet>
  );
}

export function SuggestedSegmentButton({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState(createSegmentFromSuggestion, INITIAL_STATE);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" loading={pending} aria-label={`Create segment ${name}`}>
        <Sparkles className="size-4" aria-hidden="true" />
        Create segment
      </Button>
      <div aria-live="polite">
        <Notice state={state} />
      </div>
    </form>
  );
}

export function DeleteSegmentButton({ id, name }: { id: string; name: string }) {
  return (
    <FormSheet action={deleteSegment} title={`Delete the segment ${name}?`} submitLabel="Delete segment" destructive triggerVariant="ghost" triggerLabel={`Delete segment ${name}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">Contacts are not affected. Any flow that uses this segment loses its audience.</p>
    </FormSheet>
  );
}

export function AddDealButton({ contacts }: { contacts: { id: string; label: string }[] }) {
  return (
    <FormSheet action={addDeal} title="Add a deal" submitLabel="Save deal" triggerVariant="primary" triggerSize="md" trigger={<><Plus className="size-4" aria-hidden="true" />Add deal</>}>
      <TextField id="deal-title" name="title" label="Deal title" required maxLength={200} />
      <TextField id="deal-amount" name="amount" inputMode="decimal" label="Amount (USD)" />
      <SelectField id="deal-contact" name="contact_id" label="Contact (optional)" defaultValue="">
        <option value="">No contact</option>
        {contacts.slice(0, 300).map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </SelectField>
    </FormSheet>
  );
}

export function DealStageForm({ id, stage, title }: { id: string; stage: string; title: string }) {
  const [state, action, pending] = useActionState(updateDealStage, INITIAL_STATE);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`deal-stage-${id}`} className="sr-only">
        Stage for {title}
      </label>
      <select id={`deal-stage-${id}`} name="stage" defaultValue={stage} className="h-11 rounded-lg border border-line bg-white px-3 text-base md:h-9 md:text-sm">
        {DEAL_STAGES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      <Button type="submit" variant="secondary" size="sm" loading={pending}>
        Move
      </Button>
      {state.error && <span role="alert" className="text-xs text-red-700">{state.error}</span>}
    </form>
  );
}

export function DeleteDealButton({ id, title }: { id: string; title: string }) {
  return (
    <FormSheet action={deleteDeal} title={`Delete the deal ${title}?`} submitLabel="Delete deal" destructive triggerVariant="ghost" triggerLabel={`Delete deal ${title}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">This cannot be undone.</p>
    </FormSheet>
  );
}
