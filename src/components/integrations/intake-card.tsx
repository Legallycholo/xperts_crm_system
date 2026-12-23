"use client";

import { useActionState } from "react";
import { createIntakeKey, type IntakeState } from "@/app/(app)/integrations/actions";
import { INPUT, Notice } from "@/components/forms/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

export function IntakeCard({ createdAt, lastLead, ready }: { createdAt: string | null; lastLead: string; ready: boolean }) {
  const [state, action, pending] = useActionState<IntakeState>(createIntakeKey, {});
  const active = Boolean(createdAt || state.key);
  return (
    <Card>
      <CardHeader title="Website form" description="Send your website's quote form here, and every request appears in Customers with its source." action={<Badge tone={active ? "good" : "neutral"}>{active ? "On" : "Off"}</Badge>} />
      <CardBody className="space-y-3">
        {state.key ? (
          <>
            <p className="text-sm font-medium text-ink-900">Copy this address into your form&apos;s webhook setting now. It is shown only once.</p>
            <label htmlFor="intake-url" className="sr-only">
              Webhook address
            </label>
            <input id="intake-url" readOnly value={`${state.url}?key=${state.key}`} onFocus={(e) => e.currentTarget.select()} className={INPUT} />
            <p className="text-sm text-ink-600">Treat it like a password: use it only in your form builder or website server, never in the page itself. Fields it understands: name, email, phone, message, service, city, page, utm_source, utm_medium and gclid.</p>
          </>
        ) : (
          active && <p className="text-sm text-ink-600">Last lead: {lastLead}</p>
        )}
        {ready ? (
          <form action={action}>
            <Button type="submit" size="sm" variant={active ? "secondary" : "primary"} loading={pending}>
              {active ? "Make a new address" : "Turn on"}
            </Button>
            {active && !state.key && <p className="mt-2 text-xs text-ink-600">A new address replaces the old one, which stops working.</p>}
          </form>
        ) : (
          <p className="text-sm text-ink-600">Not set up on this server yet. An administrator needs to add: SUPABASE_SECRET_KEY.</p>
        )}
        <Notice state={{ error: state.error }} />
      </CardBody>
    </Card>
  );
}
