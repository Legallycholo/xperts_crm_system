/** Google Ads API (REST, GAQL). Read-only. The API version is configurable because Google retires old versions. */

type Metrics = { impressions?: string; clicks?: string; costMicros?: string; conversions?: number; conversionsValue?: number; allConversions?: number; allConversionsValue?: number };
export type AdsResult = {
  campaign?: { id?: string; name?: string; advertisingChannelType?: string };
  segments?: { date?: string; device?: string; geoTargetState?: string; geoTargetRegion?: string; conversionAction?: string };
  conversionAction?: { resourceName?: string; name?: string; category?: string; type?: string };
  metrics?: Metrics;
  geoTargetConstant?: { resourceName?: string; name?: string };
  customer?: { descriptiveName?: string };
};

const version = () => process.env.GOOGLE_ADS_API_VERSION || "v26";
const num = (v: string | number | undefined) => Number(v ?? 0) || 0;
const money = (micros: string | undefined) => Math.round((num(micros) / 1_000_000) * 100) / 100;

const CHANNEL: Record<string, string> = { SEARCH: "Search", DISPLAY: "Display", SHOPPING: "Shopping", VIDEO: "YouTube", PERFORMANCE_MAX: "Performance Max", DEMAND_GEN: "Demand Gen", SMART: "Smart", LOCAL: "Local" };
const DEVICE: Record<string, string> = { MOBILE: "Mobile", DESKTOP: "Desktop", TABLET: "Tablet", CONNECTED_TV: "Connected TV", OTHER: "Other" };

export const mapCampaignRows = (results: AdsResult[]) =>
  results.map((r) => ({
    external_id: String(r.campaign?.id ?? ""),
    name: r.campaign?.name ?? "Unnamed campaign",
    campaign_type: CHANNEL[r.campaign?.advertisingChannelType ?? ""] ?? "Other",
    stat_date: r.segments?.date ?? "",
    impressions: num(r.metrics?.impressions),
    clicks: num(r.metrics?.clicks),
    spend: money(r.metrics?.costMicros),
    conversions: Math.round(num(r.metrics?.conversions) * 100) / 100,
    conversion_value: Math.round(num(r.metrics?.conversionsValue) * 100) / 100,
  }));

export const mapDeviceRows = (results: AdsResult[]) =>
  results.map((r) => ({
    stat_date: r.segments?.date ?? "",
    value: DEVICE[r.segments?.device ?? ""] ?? "Other",
    spend: money(r.metrics?.costMicros),
    clicks: num(r.metrics?.clicks),
    conversions: Math.round(num(r.metrics?.conversions) * 100) / 100,
  }));

export type AdsAction = { external_id: string; name: string; category: string; type: string };

/** The conversion actions set up in the account, for example "Calls from ads" or "Quote form". */
export const mapActions = (results: AdsResult[]): AdsAction[] =>
  results
    .map((r) => ({ external_id: r.conversionAction?.resourceName ?? "", name: (r.conversionAction?.name ?? "Unnamed conversion").slice(0, 200), category: r.conversionAction?.category ?? "", type: r.conversionAction?.type ?? "" }))
    .filter((a) => a.external_id);

/** Conversions per action, campaign and day. "All conversions" is used, because calls are often not a primary goal in Google Ads. */
export const mapConversionRows = (results: AdsResult[]) =>
  results.map((r) => ({
    action: r.segments?.conversionAction ?? "",
    campaign: String(r.campaign?.id ?? ""),
    stat_date: r.segments?.date ?? "",
    conversions: Math.round(num(r.metrics?.allConversions) * 100) / 100,
    value: Math.round(num(r.metrics?.allConversionsValue) * 100) / 100,
  }));

/** `names` maps "geoTargetConstants/21137" to "California"; unresolved ids fall back to the raw id. */
export const mapLocationRows = (results: AdsResult[], names: Map<string, string>) =>
  results.map((r) => {
    const resource = r.segments?.geoTargetState ?? r.segments?.geoTargetRegion ?? "";
    return {
      stat_date: r.segments?.date ?? "",
      value: (names.get(resource) ?? resource.replace("geoTargetConstants/", "Region ") ?? "Unknown") || "Unknown",
      spend: money(r.metrics?.costMicros),
      clicks: num(r.metrics?.clicks),
      conversions: Math.round(num(r.metrics?.conversions) * 100) / 100,
    };
  });

function headers(token: string): Record<string, string> {
  const h: Record<string, string> = { authorization: `Bearer ${token}`, "developer-token": process.env.GOOGLE_ADS_DEVELOPER_TOKEN!, "content-type": "application/json" };
  if (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID) h["login-customer-id"] = process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID.replace(/-/g, "");
  return h;
}

async function search(token: string, customerId: string, query: string): Promise<AdsResult[]> {
  const out: AdsResult[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 200; page++) {
    const res = await fetch(`https://googleads.googleapis.com/${version()}/customers/${customerId.replace(/-/g, "")}/googleAds:search`, {
      method: "POST",
      headers: headers(token),
      body: JSON.stringify({ query, pageToken }),
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = ((await res.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? "";
      throw new Error(`Google Ads returned ${res.status}. ${detail}`.trim().slice(0, 300));
    }
    const json = (await res.json()) as { results?: AdsResult[]; nextPageToken?: string };
    out.push(...(json.results ?? []));
    if (!json.nextPageToken) break;
    pageToken = json.nextPageToken;
  }
  return out;
}

export async function fetchAds(token: string, customerId: string, startDate: string, endDate: string) {
  const between = `segments.date BETWEEN '${startDate}' AND '${endDate}'`;
  const metrics = "metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value";
  const [campaigns, devices, geo] = await Promise.all([
    search(token, customerId, `SELECT campaign.id, campaign.name, campaign.advertising_channel_type, segments.date, ${metrics} FROM campaign WHERE ${between}`),
    search(token, customerId, `SELECT segments.device, segments.date, metrics.cost_micros, metrics.clicks, metrics.conversions FROM campaign WHERE ${between}`),
    search(token, customerId, `SELECT segments.geo_target_state, segments.date, metrics.cost_micros, metrics.clicks, metrics.conversions FROM geographic_view WHERE ${between}`).catch(() => [] as AdsResult[]),
  ]);

  const resources = [...new Set(geo.map((r) => r.segments?.geoTargetState).filter((v): v is string => !!v))];
  const names = new Map<string, string>();
  for (let i = 0; i < resources.length; i += 100) {
    const list = resources.slice(i, i + 100).map((r) => `'${r.replace(/[^A-Za-z0-9/]/g, "")}'`).join(",");
    const rows = await search(token, customerId, `SELECT geo_target_constant.resource_name, geo_target_constant.name FROM geo_target_constant WHERE geo_target_constant.resource_name IN (${list})`).catch(() => [] as AdsResult[]);
    for (const r of rows) if (r.geoTargetConstant?.resourceName) names.set(r.geoTargetConstant.resourceName, r.geoTargetConstant.name ?? "");
  }
  return { campaigns: mapCampaignRows(campaigns), devices: mapDeviceRows(devices), locations: mapLocationRows(geo, names) };
}

export async function fetchAdsConversions(token: string, customerId: string, startDate: string, endDate: string) {
  const [actions, rows] = await Promise.all([
    search(token, customerId, "SELECT conversion_action.resource_name, conversion_action.name, conversion_action.category, conversion_action.type FROM conversion_action"),
    search(token, customerId, `SELECT campaign.id, segments.conversion_action, segments.date, metrics.all_conversions, metrics.all_conversions_value FROM campaign WHERE segments.date BETWEEN '${startDate}' AND '${endDate}'`),
  ]);
  return { actions: mapActions(actions), rows: mapConversionRows(rows) };
}

export async function listAdsCustomers(token: string): Promise<{ id: string; name: string }[]> {
  const res = await fetch(`https://googleads.googleapis.com/${version()}/customers:listAccessibleCustomers`, { headers: headers(token), cache: "no-store" });
  if (!res.ok) throw new Error(`Google Ads returned ${res.status}.`);
  const json = (await res.json()) as { resourceNames?: string[] };
  const ids = (json.resourceNames ?? []).map((r) => r.replace("customers/", ""));
  return Promise.all(
    ids.map(async (id) => {
      const rows = await search(token, id, "SELECT customer.descriptive_name FROM customer LIMIT 1").catch(() => [] as AdsResult[]);
      return { id, name: rows[0]?.customer?.descriptiveName ? `${rows[0].customer.descriptiveName} (${id})` : id };
    }),
  );
}
