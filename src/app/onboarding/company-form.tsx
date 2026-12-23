"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { AuthState } from "@/app/login/actions";
import { createCompany } from "./actions";

export function CompanyForm() {
  const [state, action, pending] = useActionState(createCompany, {} as AuthState);
  const withZone = (data: FormData) => {
    data.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    action(data);
  };
  return (
    <form action={withZone} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="name" className="text-sm font-medium text-ink-900">
          Company name
        </label>
        <input id="name" name="name" type="text" required maxLength={120} autoComplete="organization" className="h-11 w-full rounded-lg border border-line bg-white px-3 text-base focus:border-brand-600" />
      </div>
      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={pending}>
        Create company
      </Button>
    </form>
  );
}
