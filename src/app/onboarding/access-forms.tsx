"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { AuthState } from "@/app/login/actions";
import { requestAccess, withdrawAccessRequest } from "./actions";

const FIELD = "w-full rounded-lg border border-line bg-white px-3 text-base text-ink-900 focus:border-brand-600";

export function RequestAccessForm() {
  const [state, action, pending] = useActionState(requestAccess, {} as AuthState);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="join-code" className="text-sm font-medium text-ink-900">
          Join code
        </label>
        <input id="join-code" name="code" type="text" required maxLength={32} autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${FIELD} h-11`} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="join-message" className="text-sm font-medium text-ink-900">
          Message to the Owner <span className="font-normal text-ink-600">(optional)</span>
        </label>
        <textarea id="join-message" name="message" rows={2} maxLength={500} className={`${FIELD} py-2`} />
      </div>
      <div aria-live="polite">
        {state.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state.message && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">{state.message}</p>}
      </div>
      <Button type="submit" variant="secondary" className="w-full" loading={pending}>
        Ask to join
      </Button>
    </form>
  );
}

export function WithdrawButton() {
  return (
    <form action={withdrawAccessRequest}>
      <Button type="submit" variant="secondary" className="w-full">
        Withdraw request
      </Button>
    </form>
  );
}
