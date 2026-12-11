import { describe, expect, it } from "vitest";
import { suggestSegments } from "../findings";
import { describeRules, matchesSegment, parseRules, segmentMembers } from "../segments";
import type { CrmContact } from "../types";

const NOW = new Date("2026-12-10T12:00:00Z");
const base: CrmContact = { id: "x", name: null, email: null, phone: null, source: "google / cpc", stage: "lead", lifetimeValue: 0, lastActivityAt: "2026-12-09T00:00:00Z", createdAt: "2026-11-01T00:00:00Z", adClicks30d: 0, orders30d: 0, emailOpens30d: 0 };
const c = (o: Partial<CrmContact>): CrmContact => ({ ...base, ...o });

describe("segment rules", () => {
  it("matches on stage, numbers and source", () => {
    const rules = [{ field: "stage", op: "eq", value: "customer" }, { field: "lifetime_value", op: "gte", value: 1000 }] as const;
    expect(matchesSegment(c({ stage: "customer", lifetimeValue: 1500 }), [...rules], NOW)).toBe(true);
    expect(matchesSegment(c({ stage: "customer", lifetimeValue: 500 }), [...rules], NOW)).toBe(false);
    expect(matchesSegment(c({ source: "Google / CPC" }), [{ field: "source", op: "contains", value: "cpc" }], NOW)).toBe(true);
  });
  it("computes days since activity, falling back to the created date when there is none", () => {
    const quiet = [{ field: "days_since_activity", op: "gt", value: 45 }] as const;
    expect(matchesSegment(c({ lastActivityAt: "2026-10-01T00:00:00Z" }), [...quiet], NOW)).toBe(true);
    expect(matchesSegment(c({ lastActivityAt: "2026-12-05T00:00:00Z" }), [...quiet], NOW)).toBe(false);
    expect(matchesSegment(c({ lastActivityAt: null, createdAt: "2026-09-01T00:00:00Z" }), [...quiet], NOW)).toBe(true);
    expect(matchesSegment(c({ lastActivityAt: null, createdAt: "2026-12-09T00:00:00Z" }), [...quiet], NOW)).toBe(false);
  });
  it("updates membership as behaviour changes", () => {
    const rules = [{ field: "ad_clicks_30d", op: "gte", value: 1 }, { field: "stage", op: "neq", value: "customer" }] as const;
    const before = [c({ id: "a" }), c({ id: "b", adClicks30d: 2 })];
    expect(segmentMembers(before, [...rules], NOW).map((x) => x.id)).toEqual(["b"]);
    const after = [c({ id: "a", adClicks30d: 1 }), c({ id: "b", adClicks30d: 2, stage: "customer" })];
    expect(segmentMembers(after, [...rules], NOW).map((x) => x.id)).toEqual(["a"]);
  });
});

describe("parseRules", () => {
  it("accepts valid rules and coerces numbers", () => {
    expect(parseRules([{ field: "lifetime_value", op: "gt", value: "2000" }])).toEqual([{ field: "lifetime_value", op: "gt", value: 2000 }]);
  });
  it("rejects unknown fields, bad operators, bad stages and empties", () => {
    expect(parseRules([])).toBeNull();
    expect(parseRules([{ field: "password", op: "eq", value: "x" }])).toBeNull();
    expect(parseRules([{ field: "stage", op: "gt", value: "lead" }])).toBeNull();
    expect(parseRules([{ field: "stage", op: "eq", value: "vip" }])).toBeNull();
    expect(parseRules([{ field: "lifetime_value", op: "gt", value: -5 }])).toBeNull();
    expect(parseRules("nope")).toBeNull();
  });
  it("describes rules in plain words", () => {
    expect(describeRules([{ field: "lifetime_value", op: "gte", value: 2000 }])).toBe("Lifetime value is at least $2,000");
  });
});

describe("CRM Segmenter", () => {
  const customers = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map((n, i) => c({ id: n, stage: "customer", lifetimeValue: (i + 1) * 100, lastActivityAt: i < 2 ? "2026-09-01T00:00:00Z" : "2026-12-08T00:00:00Z" }));
  it("suggests missing segments with live counts", () => {
    const out = suggestSegments([...customers, c({ id: "l1", adClicks30d: 3 })], [], NOW);
    expect(out.map((f) => f.subject)).toContain("High-value customers");
    expect(out.find((f) => f.subject.startsWith("At risk"))?.figures.count).toBe(2);
    expect(out.find((f) => f.subject.startsWith("Clicked an ad"))?.figures.count).toBe(1);
    expect(parseRules(JSON.parse(String(out[0].figures.rules)))).not.toBeNull();
  });
  it("does not re-suggest segments that already exist and skips empty ones", () => {
    const out = suggestSegments(customers, ["High-value customers", "At risk: quiet for 45+ days"], NOW);
    expect(out).toEqual([]);
  });
});
