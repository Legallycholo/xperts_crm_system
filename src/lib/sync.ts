import "server-only";
import { runAnomalyCheck } from "@/lib/agents/run";
import { syncGa4, syncGoogleAds } from "@/lib/google/sync";
import { syncMeta } from "@/lib/meta/sync";
import { syncStripe } from "@/lib/stripe/sync";
import type { AdminClient } from "@/lib/supabase/admin";

export type SyncResult = { ok: boolean; rows: number; /** A long first import still has older data to read. */ more?: boolean; error?: string };

/** Pull fresh data for one connection, whichever service it is, and record how it went. */
export async function syncIntegration(admin: AdminClient, integrationId: string): Promise<SyncResult> {
  const { data: i } = await admin.from("integrations").select("id, company_id, provider, external_account_id, last_sync_at, test_mode, sync_cursor, backfill_done").eq("id", integrationId).maybeSingle();
  if (!i) return { ok: false, rows: 0, error: "Connection not found." };
  if (!i.external_account_id) return { ok: false, rows: 0, error: "Choose an account first." };

  const { data: run } = await admin.from("sync_runs").insert({ company_id: i.company_id, provider: i.provider }).select("id").single();
  const finish = (row: { status: string; rows_written?: number; error?: string }) => (run ? admin.from("sync_runs").update({ finished_at: new Date().toISOString(), ...row }).eq("id", run.id) : null);
  try {
    const google = { ...i, external_account_id: i.external_account_id };
    let rows = 0;
    let more = false;
    if (i.provider === "ga4") rows = await syncGa4(admin, google);
    else if (i.provider === "google_ads") rows = await syncGoogleAds(admin, google);
    else if (i.provider === "stripe") ({ rows, more } = await syncStripe(admin, i));
    else if (i.provider === "meta_ads") ({ rows, more } = await syncMeta(admin, google));
    else throw new Error("This connection type cannot be synced yet.");

    await admin.from("integrations").update({ status: "connected", last_sync_at: new Date().toISOString(), last_error: null }).eq("id", i.id);
    await finish({ status: "success", rows_written: rows });
    // New ad data just landed: let the Anomaly Watcher look at it. A failure here must not fail the sync.
    if (i.provider === "ga4" || i.provider === "google_ads") await runAnomalyCheck(admin, i.company_id).catch(() => 0);
    return { ok: true, rows, more };
  } catch (e) {
    const reauth = Boolean((e as { reauth?: boolean } | null)?.reauth);
    const message = (e instanceof Error ? e.message : "Unknown error").slice(0, 400);
    await admin.from("integrations").update({ status: reauth ? "needs_reauth" : "error", last_error: message }).eq("id", i.id);
    await finish({ status: "error", error: message });
    return { ok: false, rows: 0, error: message };
  }
}
