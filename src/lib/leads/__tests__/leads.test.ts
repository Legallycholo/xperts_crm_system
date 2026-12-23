import { describe, expect, it } from "vitest";
import { mapActions, mapConversionRows } from "../../google/ads";
import { mapEvents } from "../../google/ga4";
import { sampleDataset } from "../../data/sample";
import { guessAdsAction, guessGa4Event } from "../conversions";
import { hashIntakeKey, looksLikeIntakeKey, newIntakeKey, parseLead } from "../intake";
import { leadSeries, leadSummaryFor, sampleLeads, summarizeLeads, type LeadLine } from "../summary";

const l = (source: string, kind: string, leads: number, campaign_id: string | null = null): LeadLine => ({ source, kind, label: kind, campaign_id, campaign: campaign_id, leads });

describe("lead mapping", () => {
  it("guesses from Google's types and categories", () => {
    expect(guessAdsAction({ name: "Calls from ads", category: "PHONE_CALL_LEAD", type: "AD_CALL" })).toEqual({ kind: "ad_call", counts_as_lead: true });
    expect(guessAdsAction({ name: "Phone tap", category: "PHONE_CALL_LEAD", type: "WEBPAGE" }).kind).toBe("site_call");
    expect(guessAdsAction({ name: "Quote", category: "REQUEST_QUOTE", type: "WEBPAGE" }).kind).toBe("form");
    expect(guessAdsAction({ name: "Page view", category: "PAGE_VIEW", type: "WEBPAGE" }).counts_as_lead).toBe(false);
    expect(guessGa4Event("generate_lead").kind).toBe("form");
    expect(guessGa4Event("click_to_call").kind).toBe("site_call");
    expect(guessGa4Event("hotel_view").counts_as_lead).toBe(false);
  });
  it("reads Google's answers", () => {
    expect(mapActions([{ conversionAction: { resourceName: "customers/1/conversionActions/2", name: "Form", category: "SUBMIT_LEAD_FORM", type: "WEBPAGE" } }, {}])).toHaveLength(1);
    expect(mapConversionRows([{ campaign: { id: "9" }, segments: { date: "2026-12-01", conversionAction: "customers/1/conversionActions/2" }, metrics: { allConversions: 1.499999, allConversionsValue: 0 } }])[0]).toMatchObject({ campaign: "9", conversions: 1.5 });
    expect(mapEvents({ rows: [{ dimensionValues: [{ value: "20261201" }, { value: "generate_lead" }], metricValues: [{ value: "3" }] }, { dimensionValues: [{ value: "20261201" }, { value: "scroll" }], metricValues: [{ value: "0" }] }] })).toEqual([{ stat_date: "2026-12-01", event: "generate_lead", conversions: 3 }]);
  });
});

describe("lead numbers", () => {
  it("never adds Google Ads and Analytics leads together", () => {
    const s = summarizeLeads([l("google_ads", "ad_call", 6, "a"), l("google_ads", "form", 4, "b"), l("ga4", "form", 20)], [l("google_ads", "form", 5, "b")], 500, 200, new Map([["a", { name: "A", spend: 100 }], ["b", { name: "B", spend: 300 }], ["c", { name: "C", spend: 100 }]]));
    expect(s).toMatchObject({ adLeads: 10, siteLeads: 20, costPerLead: 50, prevCostPerLead: 40, calls: 6 });
    expect(s.campaigns.map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(s.campaigns[2].costPerLead).toBeNull();
  });
  it("shows no cost per lead when there are no leads", () => {
    expect(summarizeLeads([], null, 500, null, new Map()).costPerLead).toBeNull();
  });
  it("groups long ranges by week without losing leads", () => {
    const days = Array.from({ length: 60 }, (_, i) => ({ stat_date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), source: "google_ads", leads: 1 }));
    const series = leadSeries(days, { start: "2026-01-01", end: "2026-03-01" });
    expect(series).toHaveLength(9);
    expect(series.reduce((a, b) => a + b.leads, 0)).toBe(60);
  });
  it("has a sample that matches the sample conversions", () => {
    const ds = sampleDataset();
    const { now, before } = sampleLeads(ds, "30d");
    expect(leadSummaryFor(ds, "30d", now, before).adLeads).toBeGreaterThan(0);
  });
});

describe("website form", () => {
  it("makes keys that can only be recognised by their hash", () => {
    const key = newIntakeKey();
    expect(looksLikeIntakeKey(key)).toBe(true);
    expect(looksLikeIntakeKey("lead_short")).toBe(false);
    expect(hashIntakeKey(key)).toMatch(/^[0-9a-f]{64}$/);
  });
  it("reads common form shapes", () => {
    const a = parseLead({ "First Name": "Jo", "Last Name": "Day", "Email Address": " JO@Example.com ", Phone: "(555) 010-2030", Service: "Roof", page: "https://x.co/quote?email=jo", gclid: "abc" });
    expect(a).toEqual({ lead: { name: "Jo Day", email: "jo@example.com", phone: "(555) 010-2030", message: null, source: "google / cpc", clickId: "abc", note: "Service: Roof, Page: https://x.co/quote" } });
    expect(parseLead({ data: { name: "Al", email: "al@x.co", utm_source: "Facebook", utm_medium: "Paid" } })).toMatchObject({ lead: { source: "facebook / paid" } });
  });
  it("refuses empty or bot messages", () => {
    expect(parseLead({ name: "x" })).toHaveProperty("error");
    expect(parseLead({ name: "x", email: "not-an-email" })).toHaveProperty("error");
    expect(parseLead(null)).toHaveProperty("error");
    expect(parseLead({ email: "a@x.co", _gotcha: "spam" })).toEqual({ ignored: true });
  });
});
