import { CreditCard } from "lucide-react";
import { DisconnectButton, SyncButton } from "@/components/integrations/connection-controls";
import { StripeKeyForm, StripeWebhookForm } from "@/components/integrations/stripe-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";

type Row = { id: string; status: string; test_mode: boolean; webhook_ready: boolean; backfill_done: boolean; last_error: string | null };

export function StripeCard({ row, isOwner, canSync, missing, webhookUrl, lastSync }: { row: Row | undefined; isOwner: boolean; canSync: boolean; missing: string[]; webhookUrl: string; lastSync: string }) {
  const ok = row?.status === "connected";
  const status = !row ? "Not connected" : row.status === "needs_reauth" ? "New key needed" : !ok ? "Error" : row.test_mode ? "Test mode" : "Connected";
  return (
    <Card>
      <CardBody className="flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-stripe/10 text-stripe">
              <CreditCard className="size-5" aria-hidden="true" />
            </span>
            <h2 className="text-base font-semibold">Stripe</h2>
          </div>
          <Badge tone={!row ? "neutral" : !ok ? "bad" : row.test_mode ? "warn" : "good"}>{status}</Badge>
        </div>
        <p className="text-sm text-ink-600">Card and bank payments, refunds, disputes and fees. Read only: the app cannot charge, refund or send invoices.</p>
        {row && <p className="text-sm text-ink-600">Last sync: {lastSync}</p>}
        {row?.last_error && <p className={ok ? "text-sm text-amber-700" : "text-sm text-red-700"}>{row.last_error}</p>}
        {ok && row.test_mode && <p className="text-sm text-ink-900">Practice payments are listed on Money but never counted in totals. Enter a live key to count real money.</p>}
        {ok && !row.backfill_done && <p className="text-sm text-ink-600">The last 12 months are not fully read yet. Press Sync now.</p>}
        {isOwner && ok && !row.webhook_ready && <p className="text-sm text-ink-600">Updates once a day. Turn on live updates to see payments within a minute.</p>}
        {!isOwner && !row && <p className="text-sm text-ink-600">Only an Owner can connect accounts.</p>}
        {isOwner && missing.length > 0 && !row && <p className="text-sm text-ink-600">Not set up on this server yet. An administrator needs to add: {missing.join(", ")}.</p>}
        <div className="mt-auto flex flex-wrap items-start gap-2 pt-1">
          {canSync && row && row.status !== "needs_reauth" && <SyncButton id={row.id} />}
          {isOwner && missing.length === 0 && <StripeKeyForm replace={Boolean(row)} />}
          {isOwner && row && ok && <StripeWebhookForm id={row.id} url={webhookUrl} ready={row.webhook_ready} />}
          {isOwner && row && <DisconnectButton id={row.id} name="Stripe" />}
        </div>
      </CardBody>
    </Card>
  );
}
