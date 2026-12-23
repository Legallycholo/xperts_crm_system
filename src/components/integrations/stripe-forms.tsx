"use client";

import { connectStripe, saveStripeWebhook } from "@/app/(app)/integrations/actions";
import { FormSheet } from "@/components/forms/form-sheet";
import { INPUT, TextField } from "@/components/forms/fields";

const SECRET = { type: "password", autoComplete: "off", spellCheck: false, required: true, maxLength: 260 } as const;

export function StripeKeyForm({ replace }: { replace: boolean }) {
  return (
    <FormSheet action={connectStripe} title={replace ? "Replace the Stripe key" : "Connect Stripe"} submitLabel={replace ? "Save key" : "Connect"} triggerVariant={replace ? "secondary" : "primary"} trigger={replace ? "Replace key" : "Connect"}>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-600">
        <li>In Stripe, open Developers, then API keys, and choose Create restricted key.</li>
        <li>Set Read on: Balance, Balance transaction sources, Charges and refunds, Disputes, Customers. Leave everything else on None.</li>
        <li>Create the key and paste it below. Start with a test key if you want to try it first.</li>
      </ol>
      <TextField id="stripe-key" name="key" label="Restricted key" hint="Starts with rk_live_ or rk_test_. It is stored encrypted and never shown again." {...SECRET} />
    </FormSheet>
  );
}

export function StripeWebhookForm({ id, url, ready }: { id: string; url: string; ready: boolean }) {
  return (
    <FormSheet action={saveStripeWebhook} title="Live updates from Stripe" submitLabel="Save" trigger={ready ? "Live updates: on" : "Turn on live updates"}>
      <input type="hidden" name="id" value={id} />
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-600">
        <li>In Stripe, open Developers, then Webhooks, and add an endpoint with the address below.</li>
        <li>Choose the events: charge.succeeded, charge.updated, charge.refunded, charge.dispute.closed, charge.dispute.funds_withdrawn, charge.dispute.funds_reinstated and refund.updated.</li>
        <li>Copy the signing secret Stripe shows and paste it here.</li>
      </ol>
      <div className="space-y-1.5">
        <label htmlFor="stripe-webhook-url" className="text-sm font-medium text-ink-900">
          Endpoint address
        </label>
        <input id="stripe-webhook-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} className={INPUT} />
      </div>
      <TextField id="stripe-webhook-secret" name="secret" label="Signing secret" hint="Starts with whsec_. It is stored encrypted and never shown again." {...SECRET} />
    </FormSheet>
  );
}
