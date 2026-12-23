import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { advice, defaultMinSpend, emptyTotals, viewAds, type AdInfo, type AdTotals } from "../../facebook/summary";
import { SAMPLE_ADS, sampleTotals } from "../../facebook/sample";
import { spans } from "../../facebook/load";
import { encryptSecret } from "../../google/crypto";
import type { AdminClient } from "../../supabase/admin";
import { MetaError, metaAll, metaGet, readableAccounts } from "../client";
import { creativeOf, leadsOf, placementLabel, resultType, toAdDay } from "../insights";
import { syncMeta } from "../sync";

beforeAll(() => {
  process.env.INTEGRATION_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const TOKEN = "EAA" + "x".repeat(60);

describe("client", () => {
  it("only reads, and keeps the token out of the address", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const f = (async (u: URL, init: RequestInit) => (seen.push({ url: String(u), init }), reply({ data: [1], paging: seen.length === 1 ? { cursors: { after: "c1" }, next: "https://x?access_token=secret" } : {} }))) as unknown as typeof fetch;
    expect(await metaAll(TOKEN, "act_1/ads", {}, f)).toEqual([1, 1]);
    expect(seen[1].url).toContain("after=c1");
    expect(seen.every((s) => !s.url.includes("access_token") && (s.init.method ?? "GET") === "GET")).toBe(true);
    expect(seen[0].url).toContain("/v27.0/act_1/ads");
  });
  it("explains errors and hides the token", async () => {
    const fail = (code: number, message = "x") => metaGet(TOKEN, "me", {}, (async () => reply({ error: { code, message } }, 400)) as unknown as typeof fetch, 0).catch((e) => e as MetaError);
    expect(await fail(190)).toMatchObject({ reauth: true });
    expect(await fail(200, `no ${TOKEN}`)).toMatchObject({ reauth: true });
    expect(((await fail(200, `no ${TOKEN}`)) as MetaError).message).not.toContain(TOKEN);
    expect(await fail(17)).toMatchObject({ reauth: false });
    expect(await fail(1, "Please reduce the amount of data you're asking for")).toMatchObject({ tooMuch: true });
  });
  it("refuses a token that can change ads", async () => {
    const f = ((granted: string) => async (u: URL) => reply({ data: String(u).includes("permissions") ? [{ permission: granted, status: "granted" }] : [{ account_id: "1" }] })) as unknown as (g: string) => typeof fetch;
    await expect(readableAccounts(TOKEN, f("ads_management"))).rejects.toThrow("only ads_read");
    expect(await readableAccounts(TOKEN, f("ads_read"))).toHaveLength(1);
  });
});

describe("numbers", () => {
  it("knows what each ad is trying to get", () => {
    expect(resultType("LEAD_GENERATION", "OUTCOME_LEADS")).toBe("lead");
    expect(resultType("QUALITY_CALL", "OUTCOME_LEADS")).toBe("call");
    expect(resultType("OFFSITE_CONVERSIONS", "OUTCOME_LEADS")).toBe("lead");
    expect(resultType("OFFSITE_CONVERSIONS", "OUTCOME_SALES")).toBe("purchase");
    expect(resultType("THRUPLAY", "OUTCOME_AWARENESS")).toBe("thruplay");
    expect(resultType("REACH", "OUTCOME_AWARENESS")).toBe("none");
  });
  it("counts each lead once", () => {
    const a = (action_type: string, value: string) => ({ action_type, value });
    expect(leadsOf([a("lead", "5"), a("onsite_conversion.lead_grouped", "3"), a("offsite_conversion.fb_pixel_lead", "2"), a("onsite_conversion.messaging_conversation_started_7d", "4")])).toBe(9);
    expect(leadsOf([a("onsite_conversion.lead_grouped", "3"), a("offsite_conversion.fb_pixel_lead", "2")])).toBe(5);
    expect(leadsOf(undefined)).toBe(0);
  });
  it("reads a day of one ad", () => {
    const d = toAdDay({ ad_id: "9", date_start: "2026-12-01", spend: "12.345", impressions: "1000", inline_link_clicks: "20", optimization_goal: "LEAD_GENERATION", actions: [{ action_type: "lead", value: "2" }, { action_type: "video_view", value: "300" }], video_play_actions: [{ action_type: "video_view", value: "800" }], video_avg_time_watched_actions: [{ action_type: "video_view", value: "5" }], video_thruplay_watched_actions: [{ action_type: "video_view", value: "90" }] })!;
    expect(d.row).toMatchObject({ spend: 12.35, results: 2, leads: 2, video_3s: 300, video_thruplays: 90, watch_seconds: 4000 });
    expect(toAdDay({ ad_id: "9" })).toBeNull();
  });
  it("names placements and creatives", () => {
    expect(placementLabel("facebook", "facebook_reels")).toBe("Facebook Reels");
    expect(placementLabel("instagram", "instagram_stories")).toBe("Instagram Stories");
    expect(placementLabel("facebook", "feed")).toBe("Facebook Feed");
    expect(creativeOf({ id: "1", creative: { video_id: "5", thumbnail_url: "http://insecure" } })).toEqual({ creative_type: "video", thumbnail_url: null });
  });
});

const info = (id: string, extra: Partial<AdInfo> = {}): AdInfo => ({ id, external_id: id, name: id, campaign_name: "c", adset_name: null, status: "ACTIVE", result_type: "lead", creative_type: "video", thumbnail_url: null, frequency_7d: null, frequency_prev_7d: null, ...extra });
const t = (x: Partial<AdTotals>): AdTotals => ({ ...emptyTotals(), ...x });
const none = new Map<string, AdTotals>();

describe("ranking", () => {
  it("does not let a lucky small ad win, and compares like with like", () => {
    const now = new Map([["lucky", t({ spend: 5, results: 2 })], ["good", t({ spend: 300, results: 20 })], ["bad", t({ spend: 300, results: 3 })], ["zero", t({ spend: 200 })], ["views", t({ spend: 100, results: 5000 })]]);
    const { ads } = viewAds([info("bad"), info("lucky"), info("zero"), info("good"), info("views", { result_type: "thruplay" })], now, none, none, none, 50);
    expect(ads[0].id).toBe("good");
    expect(Object.fromEntries(ads.map((a) => [a.id, a.verdict]))).toEqual({ good: "winner", bad: "weak", zero: "weak", lucky: "early", views: "steady" });
  });
  it("spots a tired ad", () => {
    const week = new Map([["a", t({ impressions: 5000, link_clicks: 25 })]]);
    const before = new Map([["a", t({ impressions: 15000, link_clicks: 225 })]]);
    const now = new Map([["a", t({ spend: 100, results: 5, impressions: 20000 })]]);
    const [a] = viewAds([info("a", { frequency_7d: 3.2, frequency_prev_7d: 2.4 })], now, none, week, before).ads;
    expect(a.tired).toContain("67%");
    expect(advice(a)).toBe(a.tired);
    expect(viewAds([info("a", { frequency_7d: 1.2, frequency_prev_7d: 1.1 })], now, none, week, before).ads[0].tired).toBeNull();
  });
  it("has sensible sample data and defaults", () => {
    const s = spans("30d", "2026-12-10");
    expect(s).toEqual({ current: { start: "2026-11-11", end: "2026-12-10" }, previous: { start: "2026-10-12", end: "2026-11-10" } });
    const now = sampleTotals(s.current, "2026-12-10");
    const v = viewAds(SAMPLE_ADS, now, none, none, none);
    expect(v.ads.some((a) => a.verdict === "winner")).toBe(true);
    expect(v.ads.some((a) => a.verdict === "weak")).toBe(true);
    expect(defaultMinSpend([])).toBe(20);
  });
});

/** Just enough of the database client to run a whole sync in memory. */
function fakeDb(secret: string) {
  const tables: Record<string, Record<string, unknown>[]> = { integration_secrets: [{ integration_id: "i1", secret_enc: secret }], integrations: [{ id: "i1" }], meta_ads: [], meta_ad_daily: [], meta_dimension_daily: [], meta_reach: [] };
  const from = (name: string) => {
    let rows = tables[name];
    let patch: Record<string, unknown> | null = null;
    const q = {
      select: () => q,
      limit: () => q,
      eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === undefined || r[k] === v)), q),
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      update: (p: Record<string, unknown>) => ((patch = p), q),
      upsert: (list: Record<string, unknown>[], { onConflict }: { onConflict: string }) => {
        const keys = onConflict.split(",");
        rows = list.map((r) => {
          const hit = tables[name].find((x) => keys.every((k) => x[k] === r[k]));
          if (hit) return Object.assign(hit, r);
          const made = { id: `${name}-${tables[name].length}`, ...r };
          tables[name].push(made);
          return made;
        });
        return q;
      },
      then: (ok: (v: { data: unknown; error: null }) => unknown) => {
        if (patch) rows.forEach((r) => Object.assign(r, patch));
        return Promise.resolve({ data: rows, error: null }).then(ok);
      },
    };
    return q;
  };
  return { tables, admin: { from } as unknown as AdminClient };
}

describe("sync", () => {
  const asked: { since: string; until: string; level: string; breakdowns: string | null }[] = [];
  const api = (async (u: URL) => {
    const p = u.searchParams;
    if (u.pathname.endsWith("/ads")) return reply({ data: [{ id: "77", name: "Roof video", effective_status: "ACTIVE", creative: { video_id: "1", thumbnail_url: "https://x/y.jpg" } }, { id: "never-ran" }] });
    if (!u.pathname.endsWith("/insights")) return reply({ account_id: "1", currency: "USD", timezone_name: "America/Chicago" });
    const r = JSON.parse(p.get("time_range")!) as { since: string; until: string };
    asked.push({ ...r, level: p.get("level")!, breakdowns: p.get("breakdowns") });
    if (!p.get("time_increment")) return reply({ data: [{ ad_id: "77", reach: "500", frequency: "2.345" }] });
    if (p.get("breakdowns")) return reply({ data: [{ date_start: r.until, publisher_platform: "facebook", platform_position: "feed", spend: "3", impressions: "10" }] });
    return reply({ data: [{ ad_id: "77", ad_name: "Old name", campaign_id: "5", campaign_name: "Roofs", optimization_goal: "LEAD_GENERATION", date_start: r.until, spend: "10", impressions: "100", video_play_actions: [{ action_type: "video_view", value: "50" }] }] });
  }) as unknown as typeof fetch;

  it("loads history in steps, can be repeated, and keeps creative details", async () => {
    const db = fakeDb(encryptSecret(TOKEN));
    const now = Date.parse("2026-12-23T03:00:00Z"); // still Dec 22 in Chicago
    const base = { id: "i1", company_id: "c1", external_account_id: "1", last_sync_at: null, sync_cursor: null as string | null, backfill_done: false };
    const one = await syncMeta(db.admin, base, { fetcher: api, now, pause: 0 });
    expect(one.more).toBe(true);
    expect(asked[0]).toMatchObject({ until: "2026-12-21", level: "ad" });
    const cursor = db.tables.integrations[0].sync_cursor as string;
    asked.length = 0;
    let i = { ...base, last_sync_at: new Date(now).toISOString(), sync_cursor: cursor };
    let r = await syncMeta(db.admin, i, { fetcher: api, now, pause: 0 });
    for (let n = 0; r.more && n < 5; n++) {
      i = { ...i, sync_cursor: db.tables.integrations[0].sync_cursor as string };
      r = await syncMeta(db.admin, i, { fetcher: api, now, pause: 0 });
    }
    expect(r.more).toBe(false);
    expect(db.tables.integrations[0]).toMatchObject({ backfill_done: true, sync_cursor: null });
    // Every stretch of days is stored once, back to 400 days.
    const dates = db.tables.meta_ad_daily.map((d) => d.stat_date as string);
    expect(new Set(dates).size).toBe(dates.length);
    expect(asked.map((a) => a.since).sort()[0]).toBe("2025-11-17");
    expect(db.tables.meta_ads).toHaveLength(1);
    expect(db.tables.meta_ads[0]).toMatchObject({ name: "Roof video", creative_type: "video", thumbnail_url: "https://x/y.jpg", result_type: "lead", frequency_7d: 2.35 });
    expect(db.tables.meta_reach).toHaveLength(4);
    // Breakdowns only for recent days.
    expect(asked.filter((a) => a.breakdowns).every((a) => a.until >= "2026-09-23")).toBe(true);
  });

  it("splits a question Facebook finds too big, and refuses other currencies", async () => {
    const db = fakeDb(encryptSecret(TOKEN));
    const i = { id: "i1", company_id: "c1", external_account_id: "1", last_sync_at: "2026-12-22T00:00:00Z", sync_cursor: null, backfill_done: true };
    const picky = (async (u: URL, init: RequestInit) => {
      const r = u.searchParams.get("time_range");
      const span = r ? (JSON.parse(r) as { since: string; until: string }) : null;
      if (span && u.searchParams.get("time_increment") && Date.parse(span.until) - Date.parse(span.since) > 4 * 86_400_000) return reply({ error: { code: 1, message: "Please reduce the amount of data" } }, 500);
      return api(u, init);
    }) as unknown as typeof fetch;
    expect((await syncMeta(db.admin, i, { fetcher: picky, now: Date.parse("2026-12-23T12:00:00Z"), pause: 0 })).more).toBe(false);
    expect(db.tables.meta_ad_daily.length).toBeGreaterThan(2);
    const euro = (async () => reply({ currency: "EUR" })) as unknown as typeof fetch;
    await expect(syncMeta(db.admin, i, { fetcher: euro, pause: 0 })).rejects.toThrow("US dollars");
  });
});
