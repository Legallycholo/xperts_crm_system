"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { INITIAL_STATE, type ActionState } from "@/lib/action-state";
import { useToast } from "@/components/ui/toast";
import { Notice } from "./fields";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** A button that opens a bottom sheet / side panel holding a form wired to a server action. Closes on success. */
export function FormSheet({
  trigger,
  title,
  submitLabel,
  action,
  children,
  triggerVariant = "secondary",
  triggerSize = "sm",
  triggerLabel,
  destructive,
  controlled,
}: {
  trigger: ReactNode;
  title: string;
  submitLabel: string;
  action: Action;
  children: ReactNode;
  triggerVariant?: "primary" | "secondary" | "ghost" | "destructive";
  triggerSize?: "md" | "sm";
  triggerLabel?: string;
  destructive?: boolean;
  /** When set, the parent owns open/close and no trigger button is rendered. */
  controlled?: { open: boolean; onClose: () => void };
}) {
  const [innerOpen, setInnerOpen] = useState(false);
  const toast = useToast();
  const open = controlled ? controlled.open : innerOpen;
  const setOpen = (v: boolean) => (controlled ? !v && controlled.onClose() : setInnerOpen(v));
  // Close from inside the action (not an effect) once the server says it worked.
  const [state, formAction, pending] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result.ok) {
      setOpen(false);
      toast(result.message ?? "Saved");
    }
    return result;
  }, INITIAL_STATE);

  return (
    <>
      {!controlled && (
        <Button variant={triggerVariant} size={triggerSize} onClick={() => setOpen(true)} aria-label={triggerLabel}>
          {trigger}
        </Button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={title} panel>
        <form action={formAction} className="space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:p-5">
          {children}
          <Notice state={state} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "primary"} loading={pending}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
