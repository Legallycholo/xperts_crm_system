"use client";

import { connectMeta } from "@/app/(app)/integrations/actions";
import { FormSheet } from "@/components/forms/form-sheet";
import { TextField } from "@/components/forms/fields";

export function MetaTokenForm({ replace }: { replace: boolean }) {
  return (
    <FormSheet action={connectMeta} title={replace ? "Replace the Facebook token" : "Connect Facebook ads"} submitLabel={replace ? "Save token" : "Connect"} triggerVariant={replace ? "secondary" : "primary"} trigger={replace ? "Replace token" : "Connect"}>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-600">
        <li>In Meta Business settings, open Users, then System users, and add one.</li>
        <li>Give it access to your ad account, to view performance only.</li>
        <li>Generate a token for your app with only the ads_read permission, and paste it below.</li>
      </ol>
      <TextField id="meta-token" name="token" label="Access token" hint="Starts with EAA. It is stored encrypted and never shown again." type="password" autoComplete="off" spellCheck={false} required maxLength={600} />
      <TextField id="meta-account" name="account" label="Ad account ID (optional)" hint="Only needed if the token can see more than one. Choosing a different account replaces the numbers from the old one." inputMode="numeric" maxLength={40} />
    </FormSheet>
  );
}
