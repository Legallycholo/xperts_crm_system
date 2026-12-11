"use client";

import { useActionState, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice, SelectField } from "@/components/forms/fields";
import { importFile } from "@/app/(app)/integrations/actions";
import { INITIAL_STATE } from "@/lib/action-state";

export type ImportOption = { kind: string; label: string; hint: string };

export function ImportForm({ options }: { options: ImportOption[] }) {
  const [state, action, pending] = useActionState(importFile, INITIAL_STATE);
  const [kind, setKind] = useState(options[0].kind);
  const fileRef = useRef<HTMLInputElement>(null);
  const hint = options.find((o) => o.kind === kind)?.hint;

  return (
    <form action={action} className="space-y-4">
      <SelectField id="import-kind" name="kind" label="What is in the file?" value={kind} onChange={(e) => setKind(e.target.value)}>
        {options.map((o) => (
          <option key={o.kind} value={o.kind}>
            {o.label}
          </option>
        ))}
      </SelectField>
      <p className="text-sm text-ink-600">{hint}</p>
      <div className="space-y-1.5">
        <label htmlFor="import-file" className="text-sm font-medium text-ink-900">
          CSV file (up to 4 MB)
        </label>
        <input
          ref={fileRef}
          id="import-file"
          name="file"
          type="file"
          accept=".csv,.tsv,.txt,text/csv"
          required
          className="block w-full rounded-lg border border-line bg-white p-2 text-sm file:mr-3 file:h-9 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:font-medium file:text-brand-700"
        />
      </div>
      <div aria-live="polite">
        <Notice state={state} />
      </div>
      <Button type="submit" loading={pending}>
        <Upload className="size-4" aria-hidden="true" />
        Import file
      </Button>
      <p className="text-xs text-ink-600">Importing the same file twice is safe: ad and analytics rows are updated in place, and expense or revenue rows that already exist are skipped.</p>
    </form>
  );
}
