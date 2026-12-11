"use client";

import { useActionState } from "react";
import { Check, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/forms/fields";
import { decideRecommendation, dismissAlert, runAnalysis } from "@/app/(app)/agents/actions";
import { INITIAL_STATE } from "@/lib/action-state";

export function RunAnalysisForm({ range, disabledReason }: { range: string; disabledReason?: string }) {
  const [state, action, pending] = useActionState(runAnalysis, INITIAL_STATE);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="range" value={range} />
      <Button type="submit" size="md" loading={pending} disabled={!!disabledReason} disabledReason={disabledReason}>
        <Play className="size-4" aria-hidden="true" />
        Run analysis
      </Button>
      <div aria-live="polite">
        <Notice state={state} />
      </div>
    </form>
  );
}

export function DecideButtons({ id, subject }: { id: string; subject: string }) {
  const [state, action, pending] = useActionState(decideRecommendation, INITIAL_STATE);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" name="decision" value="approved" size="sm" loading={pending} aria-label={`Approve: ${subject}`}>
        <Check className="size-4" aria-hidden="true" />
        Approve
      </Button>
      <Button type="submit" name="decision" value="dismissed" variant="secondary" size="sm" disabled={pending} aria-label={`Dismiss: ${subject}`}>
        <X className="size-4" aria-hidden="true" />
        Dismiss
      </Button>
      {state.error && (
        <span role="alert" className="text-xs text-red-700">
          {state.error}
        </span>
      )}
    </form>
  );
}

export function DismissAlertButton({ id, title }: { id: string; title: string }) {
  const [state, action, pending] = useActionState(dismissAlert, INITIAL_STATE);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="secondary" size="sm" loading={pending} aria-label={`Dismiss alert: ${title}`}>
        Dismiss
      </Button>
      {state.error && (
        <span role="alert" className="ml-2 text-xs text-red-700">
          {state.error}
        </span>
      )}
    </form>
  );
}
