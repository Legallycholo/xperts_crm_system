import "server-only";
import { runAnomalyCheck } from "@/lib/agents/run";
import type { AdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "./crypto";
import { fetchAds, listAdsCustomers } from "./ads";
import { fetchGa4, listGa4Properties } from "./ga4";
import { GoogleAuthError, accessTokenFor } from "./oauth";

const CHUNK = 500;
const INITIAL_DAYS = 180;
const REFRESH_DAYS = 14; // re-pull recent days: conversions are adjusted after the fact

type Result = { ok: boolean; rows: number; error?: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));

async function chunks<T>(rows: T[], write: (c: T[]) => PromiseLike<{ error: { message: string } | null }>) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await write(rows.slice(i, i + CHUNK));
    if (error) throw new Error(error.message);
  }
}

async function refreshTokenFor(admin: AdminClient, integrationId: string): Promise<string> {
  const { data, error } = await admin.from("integration_secrets").select("secret_enc").eq("integration_id", integrationId).maybeSingle();
  if (error || !data) throw new GoogleAuthError("No saved Google sign-in for this connection. Reconnect it.", true);
  return decryptSecret(data.secret_enc);
}

/** Accounts / properties the signed-in Google user can pick from, for the "choose an account" step. */
export async function accountChoices(admin: AdminClient, integrationId: string, provider: "ga4" | "google_ads") {
  const token = await accessTokenFor(await refreshTokenFor(admin, integrationId));
  return provider === "ga4" ? listGa4Properties(token) : listAdsCustomers(token);
}

/** Pull recent data from Google into the daily tables. Idempotent: reruns update rows in place. */
export async function syncIntegration(admin: AdminClient, integrationId: string): Promise<Result> {
  const { data: integration } = await admin.from("integrations").select("id, company_id, provider, external_account_id, last_sync_at").eq("id", integrationId).maybeSingle();
  if (!integration) return { ok: false, rows: 0, error: "Connection not found." };
  if (!integration.external_account_id) return { ok: false, rows: 0, error: "Choose an account first." };

  const companyId = integration.company_id;
  const { data: run } = await admin.from("sync_runs").insert({ company_id: companyId, provider: integration.provider }).select("id").single();
  let rows = 0;
  try {
    const token = await accessTokenFor(await refreshTokenFor(admin, integrationId));
    const start = daysAgo(integration.last_sync_at ? REFRESH_DAYS : INITIAL_DAYS);
    const end = iso(new Date());

    if (integration.provider === "ga4") {
      const r = await fetchGa4(token, integration.external_account_id, start, end);
      await chunks(r.daily.map((x) => ({ ...x, company_id: companyId })), (c) => admin.from("analytics_daily").upsert(c, { onConflict: "company_id,stat_date" }));
      await chunks(r.sources.map((x) => ({ ...x, company_id: companyId })), (c) => admin.from("analytics_source_daily").upsert(c, { onConflict: "company_id,stat_date,source_medium" }));
      await chunks(r.pages.map((x) => ({ ...x, company_id: companyId })), (c) => admin.from("analytics_page_daily").upsert(c, { onConflict: "company_id,stat_date,landing_page" }));
      rows = r.daily.length + r.sources.length + r.pages.length;
    } else {
      const r = await fetchAds(token, integration.external_account_id, start, end);
      const { data: existing } = await admin.from("ad_campaigns").select("id, external_id, name").eq("company_id", companyId);
      const byExternal = new Map((existing ?? []).map((c) => [c.external_id, c.id]));
      const csvByName = new Map((existing ?? []).filter((c) => c.external_id.startsWith("csv:")).map((c) => [c.name.toLowerCase(), c]));
      const incoming = new Map(r.campaigns.map((c) => [c.external_id, c]));
      for (const c of incoming.values()) {
        if (byExternal.has(c.external_id)) continue;
        const csv = csvByName.get(c.name.toLowerCase());
        if (csv) {
          // Same campaign was imported from a file earlier: adopt the real Google id instead of duplicating it.
          await admin.from("ad_campaigns").update({ external_id: c.external_id, campaign_type: c.campaign_type }).eq("id", csv.id).eq("company_id", companyId);
          byExternal.set(c.external_id, csv.id);
        } else {
          const { data: created, error } = await admin.from("ad_campaigns").insert({ company_id: companyId, external_id: c.external_id, name: c.name, campaign_type: c.campaign_type }).select("id").single();
          if (error || !created) throw new Error(error?.message ?? "Could not save a campaign.");
          byExternal.set(c.external_id, created.id);
        }
      }
      const stats = r.campaigns.map((c) => ({
        company_id: companyId,
        campaign_id: byExternal.get(c.external_id)!,
        stat_date: c.stat_date,
        impressions: c.impressions,
        clicks: c.clicks,
        spend: c.spend,
        conversions: c.conversions,
        conversion_value: c.conversion_value,
      }));
      await chunks(stats, (c) => admin.from("ad_daily_stats").upsert(c, { onConflict: "campaign_id,stat_date" }));

      // Several campaigns share a device/location on a day: sum them so the upsert never repeats a key.
      const dim = (dimension: "device" | "location", list: { stat_date: string; value: string; spend: number; clicks: number; conversions: number }[]) => {
        const merged = new Map<string, { company_id: string; stat_date: string; dimension: string; value: string; spend: number; clicks: number; conversions: number }>();
        for (const x of list) {
          const key = `${x.stat_date}|${x.value}`;
          const cur = merged.get(key) ?? { company_id: companyId, stat_date: x.stat_date, dimension, value: x.value.slice(0, 200), spend: 0, clicks: 0, conversions: 0 };
          cur.spend += x.spend;
          cur.clicks += x.clicks;
          cur.conversions += x.conversions;
          merged.set(key, cur);
        }
        return [...merged.values()].map((m) => ({ ...m, spend: Math.round(m.spend * 100) / 100, conversions: Math.round(m.conversions * 100) / 100 }));
      };
      const dims = [...dim("device", r.devices), ...dim("location", r.locations)];
      await chunks(dims, (c) => admin.from("ad_dimension_daily").upsert(c, { onConflict: "company_id,stat_date,dimension,value" }));
      rows = stats.length + dims.length;
    }

    await admin.from("integrations").update({ status: "connected", last_sync_at: new Date().toISOString(), last_error: null }).eq("id", integrationId);
    if (run) await admin.from("sync_runs").update({ status: "success", finished_at: new Date().toISOString(), rows_written: rows }).eq("id", run.id);
    // New data just landed: let the Anomaly Watcher look at it. A failure here must not fail the sync.
    await runAnomalyCheck(admin, companyId).catch(() => 0);
    return { ok: true, rows };
  } catch (e) {
    const reauth = e instanceof GoogleAuthError && e.reauth;
    const message = (e instanceof Error ? e.message : "Unknown error").slice(0, 400);
    await admin.from("integrations").update({ status: reauth ? "needs_reauth" : "error", last_error: message }).eq("id", integrationId);
    if (run) await admin.from("sync_runs").update({ status: "error", finished_at: new Date().toISOString(), error: message }).eq("id", run.id);
    return { ok: false, rows, error: message };
  }
}
