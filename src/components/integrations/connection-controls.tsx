"use client";

import { useActionState } from "react";
import { RefreshCw, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormSheet } from "@/components/forms/form-sheet";
import { Notice, SelectField } from "@/components/forms/fields";
import { disconnectIntegration, selectAccount, syncNow } from "@/app/(app)/integrations/actions";
import { INITIAL_STATE, type ActionState } from "@/lib/action-state";
import { useToast } from "@/components/ui/toast";
import { replayWash } from "@/components/layout/shell-provider";

export function SyncButton({ id }: { id: string }) {
  const toast = useToast();
  const [state, action, pending] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await syncNow(prev, formData);
    if (result.ok) {
      toast(result.message ?? "Sync finished");
      replayWash();
    }
    return result;
  }, INITIAL_STATE);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="secondary" size="sm" loading={pending}>
        <RefreshCw className="size-4" aria-hidden="true" />
        Sync now
      </Button>
      <div aria-live="polite">
        <Notice state={state} />
      </div>
    </form>
  );
}

export function AccountPicker({ id, choices, label }: { id: string; choices: { id: string; name: string }[]; label: string }) {
  const [state, action, pending] = useActionState(selectAccount, INITIAL_STATE);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {choices.length === 0 ? (
        <p className="text-sm text-ink-600">This Google sign-in has no {label} available. Reconnect with a Google account that can see it.</p>
      ) : (
        <>
          <SelectField id={`account-${id}`} name="account" label={`Choose the ${label} to read`} defaultValue="">
            <option value="" disabled>
              Select one
            </option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <Button type="submit" loading={pending}>
            Use this {label}
          </Button>
        </>
      )}
      <div aria-live="polite">
        <Notice state={state} />
      </div>
    </form>
  );
}

export function DisconnectButton({ id, name }: { id: string; name: string }) {
  return (
    <FormSheet action={disconnectIntegration} title={`Disconnect ${name}?`} submitLabel="Disconnect" destructive triggerVariant="ghost" triggerLabel={`Disconnect ${name}`} trigger={<><Unplug className="size-4" aria-hidden="true" />Disconnect</>}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">Syncing stops and the saved Google sign-in is deleted. Numbers already pulled into the app stay.</p>
    </FormSheet>
  );
}
