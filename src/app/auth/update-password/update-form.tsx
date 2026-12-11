"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { updatePassword, type AuthState } from "@/app/login/actions";

const FIELD = "h-11 w-full rounded-lg border border-line bg-white px-3 text-base text-ink-900 focus:border-brand-600";

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, {} as AuthState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <label htmlFor="password" className="text-sm font-medium text-ink-900">
          New password
        </label>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} className={FIELD} />
        <p className="text-xs text-ink-600">At least 8 characters.</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="confirm" className="text-sm font-medium text-ink-900">
          Repeat the new password
        </label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} className={FIELD} />
      </div>
      <div aria-live="polite">
        {state.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {state.error}
          </p>
        )}
      </div>
      <Button type="submit" className="w-full" loading={pending}>
        Save new password
      </Button>
    </form>
  );
}
