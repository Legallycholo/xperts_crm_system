/** Google Analytics 4 Data API (v1beta): read-only reports, mapped into our daily tables. */

export type Ga4Row = { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] };
export type Ga4Report = { rows?: Ga4Row[]; rowCount?: number };

const ymd = (v: string) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
const n = (v: string | undefined) => Number(v ?? 0) || 0;

export const mapDaily = (report: Ga4Report) =>
  (report.rows ?? []).map((r) => ({
    stat_date: ymd(r.dimensionValues?.[0]?.value ?? ""),
    sessions: n(r.metricValues?.[0]?.value),
    users: n(r.metricValues?.[1]?.value),
    engaged_sessions: n(r.metricValues?.[2]?.value),
    conversions: n(r.metricValues?.[3]?.value),
  }));

export const mapSources = (report: Ga4Report) =>
  (report.rows ?? []).map((r) => ({
    stat_date: ymd(r.dimensionValues?.[0]?.value ?? ""),
    source_medium: (r.dimensionValues?.[1]?.value || "(not set)").slice(0, 200),
    sessions: n(r.metricValues?.[0]?.value),
    conversions: n(r.metricValues?.[1]?.value),
  }));

export const mapPages = (report: Ga4Report) =>
  (report.rows ?? []).map((r) => ({
    stat_date: ymd(r.dimensionValues?.[0]?.value ?? ""),
    landing_page: (r.dimensionValues?.[1]?.value || "(not set)").slice(0, 500),
    sessions: n(r.metricValues?.[0]?.value),
    conversions: n(r.metricValues?.[1]?.value),
  }));

/** Key events by name, for example "generate_lead" or "click_to_call". Days without any are left out. */
export const mapEvents = (report: Ga4Report) =>
  (report.rows ?? [])
    .map((r) => ({ stat_date: ymd(r.dimensionValues?.[0]?.value ?? ""), event: (r.dimensionValues?.[1]?.value ?? "").slice(0, 200), conversions: n(r.metricValues?.[0]?.value) }))
    .filter((r) => r.event && r.conversions > 0);

async function runReport(token: string, property: string, body: Record<string, unknown>): Promise<Ga4Report> {
  const all: Ga4Row[] = [];
  const limit = 100_000;
  for (let offset = 0; offset < 1_000_000; offset += limit) {
    const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(property)}:runReport`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ ...body, limit, offset }),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Google Analytics returned ${res.status}.`);
    const json = (await res.json()) as Ga4Report;
    all.push(...(json.rows ?? []));
    if ((json.rows?.length ?? 0) < limit) break;
  }
  return { rows: all };
}

export async function fetchGa4(token: string, property: string, startDate: string, endDate: string) {
  const dateRanges = [{ startDate, endDate }];
  const dim = (name: string) => ({ name });
  const [daily, sources, pages, events] = await Promise.all([
    runReport(token, property, { dateRanges, dimensions: [dim("date")], metrics: ["sessions", "totalUsers", "engagedSessions", "keyEvents"].map(dim) }),
    runReport(token, property, { dateRanges, dimensions: [dim("date"), dim("sessionSourceMedium")], metrics: ["sessions", "keyEvents"].map(dim) }),
    runReport(token, property, { dateRanges, dimensions: [dim("date"), dim("landingPage")], metrics: ["sessions", "keyEvents"].map(dim) }),
    runReport(token, property, { dateRanges, dimensions: [dim("date"), dim("eventName")], metrics: [dim("keyEvents")] }),
  ]);
  return { daily: mapDaily(daily), sources: mapSources(sources), pages: mapPages(pages), events: mapEvents(events) };
}

export async function listGa4Properties(token: string): Promise<{ id: string; name: string }[]> {
  const res = await fetch("https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200", { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) throw new Error(`Google Analytics returned ${res.status}.`);
  const json = (await res.json()) as { accountSummaries?: { displayName?: string; propertySummaries?: { property?: string; displayName?: string }[] }[] };
  return (json.accountSummaries ?? []).flatMap((a) =>
    (a.propertySummaries ?? []).map((p) => ({ id: (p.property ?? "").replace("properties/", ""), name: `${p.displayName ?? "Property"} (${a.displayName ?? "account"})` })),
  );
}
