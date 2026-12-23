import "server-only";
import { decryptSecret } from "@/lib/google/crypto";
import type { AdminClient } from "@/lib/supabase/admin";
import { MetaError, metaAll, metaGet, type MetaAccount } from "./client";
import { AD_FIELDS, DIMENSIONS, creativeOf, toAdDay, toDimension, type AdDay, type AdListing, type InsightRow, type ResultType } from "./insights";

const DAY_MS = 86_400_000;
/** Facebook keeps changing recent days (late leads), so the daily run reads them again. */
const RECHECK_DAYS = 28;
/** Enough for "same month last year" on Money. */
const HISTORY_DAYS = 400;
/** Placement, device, age and gender are only shown for recent ranges. */
const BREAKDOWN_DAYS = 90;
const CHUNK_DAYS = 14;
/** Keeps one run inside the server time limit; a longer first import continues on the next run. */
const MAX_CHUNKS = 12;

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
const plus = (day: string, n: number) => iso(ms(day) + n * DAY_MS);

type Span = { since: string; until: string };
type Ctx = { admin: AdminClient; companyId: string; token: string; act: string; fetcher?: typeof fetch; pause?: number };
export type MetaIntegration = { id: string; company_id: string; external_account_id: string; last_sync_at: string | null; sync_cursor: string | null; backfill_done: boolean };

const range = (s: Span) => JSON.stringify(s);

/** Reads a date range and, when Facebook says it is too much at once, splits it in half. */
async function insights(c: Ctx, s: Span, params: Record<string, string>): Promise<InsightRow[]> {
  try {
    return await metaAll<InsightRow>(c.token, `${c.act}/insights`, { ...params, time_range: range(s), time_increment: "1" }, c.fetcher, c.pause);
  } catch (e) {
    const days = (ms(s.until) - ms(s.since)) / DAY_MS;
    if (!(e instanceof MetaError) || !e.tooMuch || days < 1) throw e;
    const middle = plus(s.since, Math.floor(days / 2));
    return [...(await insights(c, { since: s.since, until: middle }, params)), ...(await insights(c, { since: plus(middle, 1), until: s.until }, params))];
  }
}

async function write<T>(rows: T[], fn: (chunk: T[]) => PromiseLike<{ error: { message: string } | null }>) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await fn(rows.slice(i, i + 500));
    if (error) throw new Error(error.message);
  }
}

/** One stretch of days: ads that ran, their numbers per day, and the account breakdowns. */
async function readSpan(c: Ctx, s: Span, breakdowns: boolean): Promise<number> {
  const raw = await insights(c, s, { level: "ad", fields: AD_FIELDS });
  const ads = new Map<string, { source: InsightRow; type: ResultType; video: boolean }>();
  const days: { external_id: string; row: AdDay }[] = [];
  for (const r of raw) {
    const d = toAdDay(r);
    if (!d) continue;
    days.push(d);
    ads.set(d.external_id, { source: r, type: d.type, video: d.row.video_starts > 0 || (ads.get(d.external_id)?.video ?? false) });
  }
  const ids = new Map<string, string>();
  await write([...ads], async (chunk) => {
    const res = await c.admin
      .from("meta_ads")
      .upsert(
        chunk.map(([external_id, a]) => ({
          company_id: c.companyId, external_id, name: (a.source.ad_name ?? "Ad").slice(0, 300), campaign_external_id: a.source.campaign_id ?? "", campaign_name: (a.source.campaign_name ?? "").slice(0, 300),
          adset_name: a.source.adset_name?.slice(0, 300) ?? null, objective: a.source.objective ?? null, result_type: a.type, ...(a.video ? { creative_type: "video" } : { creative_type: "other" }),
        })),
        { onConflict: "company_id,external_id" },
      )
      .select("id, external_id");
    for (const row of res.data ?? []) ids.set(row.external_id, row.id);
    return res;
  });
  await write(days, (chunk) => c.admin.from("meta_ad_daily").upsert(chunk.map((d) => ({ company_id: c.companyId, ad_id: ids.get(d.external_id)!, ...d.row })), { onConflict: "ad_id,stat_date" }));
  if (!breakdowns) return days.length;

  const parts = await Promise.all(
    DIMENSIONS.map(async (d) => (await insights(c, s, { level: "account", fields: "spend,impressions,inline_link_clicks,actions", breakdowns: d.breakdowns })).filter((r) => r.date_start).map((r) => toDimension(d.dimension, d.label(r), r))),
  );
  // Two Facebook names can end up as one label of ours, so they are added together first.
  const merged = new Map<string, ReturnType<typeof toDimension>>();
  for (const r of parts.flat()) {
    const key = `${r.stat_date}|${r.dimension}|${r.value}`;
    const m = merged.get(key);
    if (m) {
      m.spend = Math.round((m.spend + r.spend) * 100) / 100;
      m.impressions += r.impressions;
      m.link_clicks += r.link_clicks;
      m.leads += r.leads;
    } else merged.set(key, r);
  }
  await write([...merged.values()], (chunk) => c.admin.from("meta_dimension_daily").upsert(chunk.map((r) => ({ company_id: c.companyId, ...r })), { onConflict: "company_id,stat_date,dimension,value" }));
  return days.length + merged.size;
}

/** Status and picture for each ad. Picture addresses expire on Facebook's side, so they are renewed on every sync. */
async function readCreatives(c: Ctx) {
  const list = await metaAll<AdListing>(c.token, `${c.act}/ads`, { fields: "id,name,effective_status,adset{name},campaign{id,name,objective},creative.thumbnail_width(480).thumbnail_height(480){object_type,video_id,thumbnail_url,image_url}", limit: "100" }, c.fetcher, c.pause);
  const { data: known, error } = await c.admin.from("meta_ads").select("external_id, creative_type").eq("company_id", c.companyId).limit(5000);
  if (error) throw new Error(error.message);
  const types = new Map((known ?? []).map((k) => [k.external_id, k.creative_type]));
  const rows = list
    .filter((a) => types.has(a.id))
    .map((a) => {
      const look = creativeOf(a);
      return { company_id: c.companyId, external_id: a.id, name: (a.name ?? "Ad").slice(0, 300), status: a.effective_status ?? "UNKNOWN", ...look, creative_type: types.get(a.id) === "video" ? "video" : look.creative_type };
    });
  await write(rows, (chunk) => c.admin.from("meta_ads").upsert(chunk, { onConflict: "company_id,external_id" }));
}

/** People reached and how often. These cannot be added up from days, so each window is asked for. */
async function readReach(c: Ctx, through: string) {
  const windows = [["7d", plus(through, -6)], ["30d", plus(through, -29)], ["90d", plus(through, -89)], ["ytd", `${through.slice(0, 4)}-01-01`]] as const;
  const rows = await Promise.all(
    windows.map(async ([range_key, since]) => {
      const [r] = await metaAll<InsightRow>(c.token, `${c.act}/insights`, { level: "account", fields: "reach,frequency", time_range: range({ since, until: through }) }, c.fetcher, c.pause);
      return { company_id: c.companyId, range_key, through, reach: Math.round(Number(r?.reach ?? 0)), frequency: Math.round(Number(r?.frequency ?? 0) * 100) / 100 };
    }),
  );
  await write(rows, (chunk) => c.admin.from("meta_reach").upsert(chunk, { onConflict: "company_id,range_key" }));

  const week = async (until: string) => new Map((await metaAll<InsightRow>(c.token, `${c.act}/insights`, { level: "ad", fields: "ad_id,frequency", time_range: range({ since: plus(until, -6), until }) }, c.fetcher, c.pause)).map((r) => [r.ad_id, Math.round(Number(r.frequency ?? 0) * 100) / 100]));
  const [now, before] = await Promise.all([week(through), week(plus(through, -7))]);
  const { data: ads, error } = await c.admin.from("meta_ads").select("external_id, name").eq("company_id", c.companyId).limit(5000);
  if (error) throw new Error(error.message);
  await write(ads ?? [], (chunk) => c.admin.from("meta_ads").upsert(chunk.map((a) => ({ company_id: c.companyId, external_id: a.external_id, name: a.name, frequency_7d: now.get(a.external_id) ?? null, frequency_prev_7d: before.get(a.external_id) ?? null })), { onConflict: "company_id,external_id" }));
}

function yesterdayIn(timeZone: string | undefined, now: number): string {
  try {
    return plus(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now), -1);
  } catch {
    return plus(iso(now), -1);
  }
}

/** Pull from the Facebook ad account. Safe to run any number of times. */
export async function syncMeta(admin: AdminClient, i: MetaIntegration, opts: { fetcher?: typeof fetch; now?: number; pause?: number } = {}): Promise<{ rows: number; more: boolean }> {
  const { data: secret } = await admin.from("integration_secrets").select("secret_enc").eq("integration_id", i.id).maybeSingle();
  if (!secret) throw new MetaError("No saved Facebook token for this connection. Enter it again.", true);
  const c: Ctx = { admin, companyId: i.company_id, token: decryptSecret(secret.secret_enc), act: `act_${i.external_account_id}`, fetcher: opts.fetcher, pause: opts.pause };
  const now = opts.now ?? Date.now();

  const account = await metaGet<MetaAccount>(c.token, c.act, { fields: "account_id,currency,timezone_name" }, c.fetcher, c.pause);
  if (account.currency && account.currency !== "USD") throw new MetaError(`This ad account uses ${account.currency}. The app only adds up US dollars.`, false);
  const through = yesterdayIn(account.timezone_name, now);
  const oldest = plus(through, -(HISTORY_DAYS - 1));
  const breakdownFrom = plus(through, -(BREAKDOWN_DAYS - 1));

  // Newest first. After a long pause, go back to the last good sync.
  let from = plus(through, -(RECHECK_DAYS - 1));
  const last = i.last_sync_at ? plus(i.last_sync_at.slice(0, 10), -3) : null;
  if ((i.backfill_done || i.sync_cursor) && last && last < from) from = last < oldest ? oldest : last;

  let rows = 0;
  let chunks = 0;
  const walk = async (since: string, until: string, onChunk?: (since: string) => Promise<void>): Promise<boolean> => {
    let end = until;
    while (end >= since) {
      if (chunks >= MAX_CHUNKS) return false;
      const start = plus(end, -(CHUNK_DAYS - 1)) < since ? since : plus(end, -(CHUNK_DAYS - 1));
      rows += await readSpan(c, { since: start, until: end }, end >= breakdownFrom);
      chunks++;
      await onChunk?.(start);
      end = plus(start, -1);
    }
    return true;
  };

  let done = await walk(from, through);
  if (done && !i.backfill_done) {
    const until = i.sync_cursor && i.sync_cursor < from ? plus(i.sync_cursor, -1) : plus(from, -1);
    done = await walk(oldest, until, async (start) => {
      const { error } = await admin.from("integrations").update({ sync_cursor: start }).eq("id", i.id);
      if (error) throw new Error(error.message);
    });
    if (done) {
      const { error } = await admin.from("integrations").update({ backfill_done: true, sync_cursor: null }).eq("id", i.id);
      if (error) throw new Error(error.message);
    }
  }
  await readCreatives(c);
  await readReach(c, through);
  return { rows, more: !done };
}
