"use client";

import { useActionState } from "react";
import { Captcha } from "@/components/auth/captcha";
import { Button } from "@/components/ui/button";
import { requestPasswordReset, type AuthState } from "../actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, {} as AuthState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <label htmlFor="email" className="text-sm font-medium text-ink-900">
          Email
        </label>
        <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required placeholder="you@company.com" className="h-12 w-full rounded-xl border border-line bg-white px-3.5 text-base text-ink-900 placeholder:text-ink-500 focus:border-brand-600" />
      </div>
      <div aria-live="polite">
        {state.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state.message && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">{state.message}</p>}
      </div>
      <Captcha attempt={state} />
      <Button type="submit" className="h-12 w-full text-base" loading={pending}>
        Send reset link
      </Button>
    </form>
  );
}
