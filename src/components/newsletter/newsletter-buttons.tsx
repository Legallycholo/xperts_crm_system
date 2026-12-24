"use client";

import { useTransition } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { deleteIssue, removeSubscriber, updateResults } from "@/app/(app)/newsletter/actions";
import { FormSheet } from "@/components/forms/form-sheet";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function DeleteIssueButton({ id, subject }: { id: string; subject: string }) {
  return (
    <FormSheet action={deleteIssue} title={`Delete the draft ${subject}?`} submitLabel="Delete draft" destructive triggerVariant="ghost" triggerLabel={`Delete the draft ${subject}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">This cannot be undone.</p>
    </FormSheet>
  );
}

export function RemoveSubscriberButton({ id, email }: { id: string; email: string }) {
  return (
    <FormSheet action={removeSubscriber} title={`Remove ${email}?`} submitLabel="Remove" destructive triggerVariant="ghost" triggerLabel={`Remove ${email}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">They get no more newsletters. They can sign up again on the website.</p>
    </FormSheet>
  );
}

export function UpdateResultsButton() {
  const toast = useToast();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="secondary"
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await updateResults().catch(() => ({ error: "Something went wrong. Please try again." }) as Awaited<ReturnType<typeof updateResults>>);
          toast(r.error ?? r.message ?? "Up to date", r.error ? "error" : "success");
        })
      }
    >
      <RefreshCw className="size-4" aria-hidden="true" />
      Update results
    </Button>
  );
}
