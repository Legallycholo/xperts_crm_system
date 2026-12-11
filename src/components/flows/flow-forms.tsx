"use client";

import { useActionState, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormSheet } from "@/components/forms/form-sheet";
import { INPUT, SelectField, TextField } from "@/components/forms/fields";
import { createFlow, deleteFlow, setFlowStatus } from "@/app/(app)/flows/actions";
import { INITIAL_STATE } from "@/lib/action-state";
import { STEP_LABEL, type FlowStep } from "@/lib/flows/steps";

type Draft = { key: number; step: FlowStep };

function StepEditor({ d, index, count, onChange, onMove, onRemove }: { d: Draft; index: number; count: number; onChange: (s: FlowStep) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void }) {
  const s = d.step;
  return (
    <fieldset className="space-y-2 rounded-lg border border-line p-3">
      <legend className="px-1 text-sm font-medium text-ink-900">
        Step {index + 1}: {STEP_LABEL[s.type]}
      </legend>
      {s.type === "wait" && <input aria-label={`Step ${index + 1} days to wait`} inputMode="numeric" value={s.days} onChange={(e) => onChange({ type: "wait", days: Number(e.target.value.replace(/\D/g, "")) || 0 })} className={INPUT} />}
      {s.type === "email" && (
        <>
          <input aria-label={`Step ${index + 1} email subject`} placeholder="Subject" maxLength={200} value={s.subject} onChange={(e) => onChange({ ...s, subject: e.target.value })} className={INPUT} />
          <textarea aria-label={`Step ${index + 1} email body`} placeholder="Message" maxLength={5000} rows={4} value={s.body} onChange={(e) => onChange({ ...s, body: e.target.value })} className={`${INPUT} h-auto py-2`} />
        </>
      )}
      {s.type === "task" && <input aria-label={`Step ${index + 1} task`} placeholder="What should the team do?" maxLength={500} value={s.text} onChange={(e) => onChange({ type: "task", text: e.target.value })} className={INPUT} />}
      <div className="flex gap-1">
        <Button type="button" variant="ghost" size="sm" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move step ${index + 1} up`}>
          <ArrowUp className="size-4" aria-hidden="true" />
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Move step ${index + 1} down`}>
          <ArrowDown className="size-4" aria-hidden="true" />
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label={`Remove step ${index + 1}`}>
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </fieldset>
  );
}

export function NewFlowButton({ segments }: { segments: { id: string; name: string }[] }) {
  const [drafts, setDrafts] = useState<Draft[]>([{ key: 1, step: { type: "email", subject: "", body: "" } }]);
  const [next, setNext] = useState(2);
  const add = (type: FlowStep["type"]) => {
    const step: FlowStep = type === "wait" ? { type, days: 3 } : type === "email" ? { type, subject: "", body: "" } : { type, text: "" };
    setDrafts((d) => [...d, { key: next, step }]);
    setNext((n) => n + 1);
  };
  const move = (i: number, dir: -1 | 1) =>
    setDrafts((d) => {
      const copy = [...d];
      [copy[i], copy[i + dir]] = [copy[i + dir], copy[i]];
      return copy;
    });

  return (
    <FormSheet action={createFlow} title="Create a flow" submitLabel="Save as draft" triggerVariant="primary" triggerSize="md" trigger={<><Plus className="size-4" aria-hidden="true" />Create flow</>}>
      <TextField id="flow-name" name="name" label="Flow name" required maxLength={120} />
      <SelectField id="flow-segment" name="segment_id" label="Who gets it?" defaultValue="">
        <option value="">Choose a segment later</option>
        {segments.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </SelectField>
      <input type="hidden" name="steps" value={JSON.stringify(drafts.map((d) => d.step))} />
      <div className="space-y-3">
        {drafts.map((d, i) => (
          <StepEditor key={d.key} d={d} index={i} count={drafts.length} onChange={(step) => setDrafts((all) => all.map((x) => (x.key === d.key ? { ...x, step } : x)))} onMove={(dir) => move(i, dir)} onRemove={() => setDrafts((all) => all.filter((x) => x.key !== d.key))} />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => add("email")} disabled={drafts.length >= 20}>Add email</Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => add("wait")} disabled={drafts.length >= 20}>Add wait</Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => add("task")} disabled={drafts.length >= 20}>Add task</Button>
      </div>
    </FormSheet>
  );
}

export function FlowStatusForm({ id, status, name }: { id: string; status: string; name: string }) {
  const [state, action, pending] = useActionState(setFlowStatus, INITIAL_STATE);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`flow-status-${id}`} className="sr-only">
        Status of {name}
      </label>
      <select id={`flow-status-${id}`} name="status" key={status} defaultValue={status} className="h-11 rounded-lg border border-line bg-white px-3 text-base md:h-9 md:text-sm">
        <option value="draft">Draft</option>
        <option value="live">Live</option>
        <option value="paused">Paused</option>
      </select>
      <Button type="submit" variant="secondary" size="sm" loading={pending} >
        Save
      </Button>
      {state.error && <span role="alert" className="text-xs text-red-700">{state.error}</span>}
    </form>
  );
}

export function DeleteFlowButton({ id, name }: { id: string; name: string }) {
  return (
    <FormSheet action={deleteFlow} title={`Delete the flow ${name}?`} submitLabel="Delete flow" destructive triggerVariant="ghost" triggerLabel={`Delete flow ${name}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">This cannot be undone.</p>
    </FormSheet>
  );
}
