import type { Metadata } from "next";
import { Plug } from "lucide-react";
import { Can } from "@/components/can";
import { AccountPicker, DisconnectButton, SyncButton } from "@/components/integrations/connection-controls";
import { ImportForm } from "@/components/integrations/import-form";
import { IntakeCard } from "@/components/integrations/intake-card";
import { MetaCard } from "@/components/integrations/meta-card";
import { StripeCard } from "@/components/integrations/stripe-card";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { canWrite, requireSession } from "@/lib/auth/guard";
import { siteOrigin } from "@/lib/site-origin";
import { googleReady, hasServiceKey, missingForGoogle, missingForKeys } from "@/lib/env";
import { accountChoices } from "@/lib/google/sync";
import { IMPORT_KINDS } from "@/lib/import/schemas";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Integrations" };

const PROVIDERS = [
  { id: "ga4" as const, name: "Google Analytics 4", detail: "Traffic, sources, landing pages and conversions.", accountLabel: "GA4 property" },
  { id: "google_ads" as const, name: "Google Ads", detail: "Spend, clicks, campaigns, devices and locations.", accountLabel: "Google Ads account" },
];

const SOURCE_NAMES: Record<string, string> = { ga4: "Google Analytics", google_ads: "Google Ads", stripe: "Stripe", meta_ads: "Facebook ads" };

const NOTICES: Record<string, string> = {
  not_configured: "Google connections are not set up on this server yet.",
  owner: "Only an Owner can connect accounts.",
  denied: "Google sign-in was cancelled, so nothing was connected.",
  no_refresh: "Google did not return long-term access. Remove this app at myaccount.google.com/permissions and try again.",
  callback: "The Google sign-in could not be completed. Please try again.",
  save: "We could not save the connection. Please try again.",
  provider: "That connection type is not supported.",
};

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : "Never");

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  const sp = await searchParams;
  const session = await requireSession();
  const supabase = await createClient();
  const [{ data: integrations }, { data: runs }] = await Promise.all([
    supabase.from("integrations").select("id, provider, status, external_account_id, external_account_name, last_sync_at, last_error, test_mode, webhook_ready, backfill_done").eq("company_id", session.companyId),
    supabase.from("sync_runs").select("id, provider, started_at, status, rows_written, error").eq("company_id", session.companyId).order("started_at", { ascending: false }).limit(10),
  ]);
  const isOwner = session.role === "owner";
  const { data: intake } = isOwner ? await supabase.from("lead_intake").select("created_at, last_lead_at").eq("company_id", session.companyId).maybeSingle() : { data: null };
  const meta = (integrations ?? []).find((i) => i.provider === "meta_ads");
  const stripe = (integrations ?? []).find((i) => i.provider === "stripe");

  // Newly connected accounts need a choice of property / customer; the list comes from Google using the stored token.
  const choices = new Map<string, { id: string; name: string }[]>();
  if (isOwner && hasServiceKey()) {
    for (const i of integrations ?? []) {
      if (i.status === "connected" && !i.external_account_id && (i.provider === "ga4" || i.provider === "google_ads")) {
        try {
          choices.set(i.id, await accountChoices(createAdminClient(), i.id, i.provider));
        } catch {
          choices.set(i.id, []);
        }
      }
    }
  }

  return (
    <>
      <PageHeader title="Integrations" description="Connect your accounts, or import files. The app only reads, it never changes anything in them." />
      {sp.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {NOTICES[sp.error] ?? "Something went wrong."}
        </p>
      )}
      {sp.connected && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">Connected. Choose the account to read below, then sync.</p>}

      <section aria-label="Connections" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {PROVIDERS.map((p) => {
          const row = (integrations ?? []).find((i) => i.provider === p.id);
          const ready = googleReady(p.id);
          const status = !row ? "Not connected" : row.status === "connected" ? (row.external_account_id ? "Connected" : "Choose an account") : row.status === "needs_reauth" ? "Reconnect needed" : "Error";
          const tone = !row ? "neutral" : row.status === "connected" ? (row.external_account_id ? "good" : "warn") : "bad";
          return (
            <Card key={p.id}>
              <CardBody className="flex h-full flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                      <Plug className="size-5" aria-hidden="true" />
                    </span>
                    <h2 className="text-base font-semibold">{p.name}</h2>
                  </div>
                  <Badge tone={tone}>{status}</Badge>
                </div>
                <p className="text-sm text-ink-600">{p.detail}</p>

                {row?.external_account_id && (
                  <dl className="text-sm">
                    <dt className="sr-only">Account</dt>
                    <dd className="font-medium">{row.external_account_name ?? row.external_account_id}</dd>
                    <dt className="sr-only">Last sync</dt>
                    <dd className="text-ink-600">Last sync: {when(row.last_sync_at)}</dd>
                  </dl>
                )}
                {row?.last_error && row.status !== "connected" && <p className="text-sm text-red-700">{row.last_error}</p>}
                {row?.last_error && row.status === "connected" && <p className="text-sm text-amber-700">Last sync problem: {row.last_error}</p>}

                {row && !row.external_account_id && row.status === "connected" && (
                  <Can permission="integrations:manage" fallback={<p className="text-sm text-ink-600">An Owner needs to choose the account.</p>}>
                    {choices.has(row.id) ? <AccountPicker id={row.id} choices={choices.get(row.id)!} label={p.accountLabel} /> : <p className="text-sm text-ink-600">Account list unavailable. Reload the page.</p>}
                  </Can>
                )}

                <div className="mt-auto flex flex-wrap items-start gap-2 pt-1">
                  {row?.external_account_id && row.status !== "needs_reauth" && <SyncButton id={row.id} />}
                  {isOwner && ready && (!row || row.status === "needs_reauth" || row.status === "error") && (
                    <a href={`/api/integrations/google/start?provider=${p.id}`} className={cn(buttonStyles({ variant: "primary" }))}>
                      {row ? "Reconnect" : "Connect"}
                    </a>
                  )}
                  {isOwner && !ready && !row && (
                    <p className="text-sm text-ink-600">Not set up on this server yet. An administrator needs to add: {missingForGoogle(p.id).join(", ")}.</p>
                  )}
                  {!isOwner && !row && <p className="text-sm text-ink-600">Only an Owner can connect accounts.</p>}
                  {row && isOwner && <DisconnectButton id={row.id} name={p.name} />}
                </div>
              </CardBody>
            </Card>
          );
        })}
        <MetaCard row={meta} isOwner={isOwner} canSync={canWrite(session)} missing={missingForKeys()} lastSync={when(meta?.last_sync_at ?? null)} />
        <StripeCard row={stripe} isOwner={isOwner} canSync={canWrite(session)} missing={missingForKeys()} webhookUrl={stripe ? `${await siteOrigin()}/api/stripe/webhook/${stripe.id}` : ""} lastSync={when(stripe?.last_sync_at ?? null)} />
      </section>

      {isOwner && <IntakeCard createdAt={intake?.created_at ?? null} lastLead={when(intake?.last_lead_at ?? null)} ready={hasServiceKey()} />}

      <Card>
        <CardHeader title="Import from a file" description="No Google connection needed. Export a report from Google Ads, Google Analytics or your accounting tool as CSV and upload it here." />
        <CardBody>
          <Can permission="budgets:edit" fallback={<p className="text-sm text-ink-600">Only an Owner or Marketer can import files.</p>}>
            <ImportForm options={IMPORT_KINDS} />
          </Can>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Recent syncs and imports" />
        <div className="mt-3 pb-1">
          {(runs ?? []).length > 0 ? (
            <DataTable
              caption="Recent syncs and imports"
              rows={runs ?? []}
              rowKey={(r) => r.id}
              columns={[
                { header: "Source", primary: true, cell: (r) => ((SOURCE_NAMES[r.provider] ?? "File import")) },
                { header: "Started", cell: (r) => when(r.started_at) },
                { header: "Status", cell: (r) => <Badge tone={r.status === "success" ? "good" : r.status === "error" ? "bad" : "neutral"}>{r.status === "success" ? "Done" : r.status === "error" ? "Failed" : "Running"}</Badge> },
                { header: "Rows", align: "right", cell: (r) => r.rows_written },
                { header: "Note", cell: (r) => r.error ?? "" },
              ]}
            />
          ) : (
            <p className="px-4 pb-3 text-sm text-ink-600 md:px-5">Nothing has been synced or imported yet.</p>
          )}
        </div>
      </Card>
    </>
  );
}
