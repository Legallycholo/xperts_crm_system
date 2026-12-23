import { Clapperboard } from "lucide-react";
import { DisconnectButton, SyncButton } from "@/components/integrations/connection-controls";
import { MetaTokenForm } from "@/components/integrations/meta-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";

type Row = { id: string; status: string; external_account_name: string | null; backfill_done: boolean; last_error: string | null };

export function MetaCard({ row, isOwner, canSync, missing, lastSync }: { row: Row | undefined; isOwner: boolean; canSync: boolean; missing: string[]; lastSync: string }) {
  const ok = row?.status === "connected";
  return (
    <Card>
      <CardBody className="flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-meta/10 text-meta">
              <Clapperboard className="size-5" aria-hidden="true" />
            </span>
            <h2 className="text-base font-semibold">Facebook ads</h2>
          </div>
          <Badge tone={!row ? "neutral" : ok ? "good" : "bad"}>{!row ? "Not connected" : ok ? "Connected" : row.status === "needs_reauth" ? "New token needed" : "Error"}</Badge>
        </div>
        <p className="text-sm text-ink-600">Facebook and Instagram ads: spend, leads and how each video performs. Read only: the app cannot change your ads.</p>
        {row && (
          <p className="text-sm text-ink-600">
            <span className="block font-medium text-ink-900">{row.external_account_name}</span>
            Last sync: {lastSync}
          </p>
        )}
        {row?.last_error && <p className={ok ? "text-sm text-amber-700" : "text-sm text-red-700"}>{row.last_error}</p>}
        {ok && !row.backfill_done && <p className="text-sm text-ink-600">Older ads are not fully read yet. Press Sync now.</p>}
        {!isOwner && !row && <p className="text-sm text-ink-600">Only an Owner can connect accounts.</p>}
        {isOwner && missing.length > 0 && !row && <p className="text-sm text-ink-600">Not set up on this server yet. An administrator needs to add: {missing.join(", ")}.</p>}
        <div className="mt-auto flex flex-wrap items-start gap-2 pt-1">
          {canSync && row && row.status !== "needs_reauth" && <SyncButton id={row.id} />}
          {isOwner && missing.length === 0 && <MetaTokenForm replace={Boolean(row)} />}
          {isOwner && row && <DisconnectButton id={row.id} name="Facebook ads" />}
        </div>
      </CardBody>
    </Card>
  );
}
