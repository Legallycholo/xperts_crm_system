import "server-only";
import type { AdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "./crypto";
import { guessAdsAction, guessGa4Event, saveConversions } from "@/lib/leads/conversions";
import { fetchAds, fetchAdsConversions, listAdsCustomers } from "./ads";
import { fetchGa4, listGa4Properties } from "./ga4";
import { GoogleAuthError, accessTokenFor } from "./oauth";

const CHUNK = 500;
const INITIAL_DAYS = 180;
const REFRESH_DAYS = 14; // re-pull recent days: conversions are adjusted after the fact

export type GoogleIntegration = { id: string; company_id: string; external_account_id: string; last_sync_at: string | null };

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

/** Pull recent Google Analytics data into the daily tables. Idempotent: reruns update rows in place. */
export async function syncGa4(admin: AdminClient, i: GoogleIntegration): Promise<number> {
  const companyId = i.company_id;
  const token = await accessTokenFor(await refreshTokenFor(admin, i.id));
  const start = daysAgo(i.last_sync_at ? REFRESH_DAYS : INITIAL_DAYS);
  const end = iso(new Date());
  const r = await fetchGa4(token, i.external_account_id, start, end);
  await chunks(r.daily.map((x) => ({ ...x, company_id: companyId })), (c) => admin.from("analytics_daily").upsert(c, { onConflict: "company_id,stat_date" }));
  await chunks(r.sources.map((x) => ({ ...x, company_id: companyId })), (c) => admin.from("analytics_source_daily").upsert(c, { onConflict: "company_id,stat_date,source_medium" }));
  await chunks(r.pages.map((x) => ({ ...x, company_id: companyId })), (c) => admin.from("analytics_page_daily").upsert(c, { onConflict: "company_id,stat_date,landing_page" }));
  const events = [...new Set(r.events.map((e) => e.event))].map((name) => ({ external_id: name, name, ...guessGa4Event(name) }));
  const saved = await saveConversions(admin, companyId, "ga4", events, r.events.map((e) => ({ action: e.event, campaign_id: null, stat_date: e.stat_date, conversions: e.conversions, value: 0 })), start);
  return r.daily.length + r.sources.length + r.pages.length + saved;
}

/** Pull recent Google Ads data into the daily tables. Idempotent: reruns update rows in place. */
export async function syncGoogleAds(admin: AdminClient, i: GoogleIntegration): Promise<number> {
  const companyId = i.company_id;
  const token = await accessTokenFor(await refreshTokenFor(admin, i.id));
  const start = daysAgo(i.last_sync_at ? REFRESH_DAYS : INITIAL_DAYS);
  const end = iso(new Date());
  const r = await fetchAds(token, i.external_account_id, start, end);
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
  const conv = await fetchAdsConversions(token, i.external_account_id, start, end);
  const actions = conv.actions.map((a) => ({ external_id: a.external_id, name: a.name, ...guessAdsAction(a) }));
  const saved = await saveConversions(admin, companyId, "google_ads", actions, conv.rows.map((x) => ({ action: x.action, campaign_id: byExternal.get(x.campaign) ?? null, stat_date: x.stat_date, conversions: x.conversions, value: x.value })), start);
  return stats.length + dims.length + saved;
}
