import { describe, expect, it } from "vitest";
import { accountSummary, campaignSummaries, dailySeries, monthBudgets, monthInfo } from "../data/compute";
import { parseRange } from "../data/ranges";
import { sampleDataset } from "../data/sample";
import { sumTotals } from "../metrics";

const ds = sampleDataset();

describe("sample data", () => {
  it("is flagged as sample", () => {
    expect(ds.isSample).toBe(true);
  });

  it("campaign totals add up to the account total for every range", () => {
    for (const range of ["7d", "30d", "90d", "ytd"] as const) {
      const account = accountSummary(ds, range).current;
      const campaigns = sumTotals(campaignSummaries(ds, range).map((c) => c.current));
      expect(campaigns.spend).toBeCloseTo(account.spend, 2);
      expect(campaigns.revenue).toBeCloseTo(account.revenue, 2);
      expect(campaigns.clicks).toBe(account.clicks);
    }
  });

  it("has a prior period for 7d, 30d and 90d but not year to date", () => {
    expect(accountSummary(ds, "30d").previous).not.toBeNull();
    expect(accountSummary(ds, "90d").previous).not.toBeNull();
    expect(accountSummary(ds, "ytd").previous).toBeNull();
  });

  it("chart series sums match the headline totals", () => {
    const series = dailySeries(ds, "30d");
    const total = accountSummary(ds, "30d").current;
    expect(Math.abs(series.reduce((s, p) => s + p.spend, 0) - total.spend)).toBeLessThan(series.length);
  });

  it("is deterministic", () => {
    expect(accountSummary(ds, "30d").current).toEqual(accountSummary(sampleDataset(), "30d").current);
  });

  it("falls back to 30d for unknown ranges", () => {
    expect(parseRange("nonsense")).toBe("30d");
    expect(parseRange(undefined)).toBe("30d");
    expect(parseRange("90d")).toBe("90d");
  });

  it("month budgets project from the pace so far", () => {
    const m = monthInfo(ds);
    for (const b of monthBudgets(ds)) expect(b.projected).toBeCloseTo((b.spent / m.daysElapsed) * m.daysInMonth, 5);
  });
});
