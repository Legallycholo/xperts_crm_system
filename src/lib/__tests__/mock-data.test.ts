import { describe, expect, it } from "vitest";
import { accountSummary, campaignSummaries, dailySeries, monthBudgets, parseRange } from "../mock-data";
import { sumTotals } from "../metrics";

describe("sample data", () => {
  it("campaign totals add up to the account total for every range", () => {
    for (const range of ["7d", "30d", "90d", "ytd"] as const) {
      const account = accountSummary(range).current;
      const campaigns = sumTotals(campaignSummaries(range).map((c) => c.current));
      expect(campaigns.spend).toBeCloseTo(account.spend, 2);
      expect(campaigns.revenue).toBeCloseTo(account.revenue, 2);
      expect(campaigns.clicks).toBe(account.clicks);
    }
  });

  it("has a prior period for 7d, 30d and 90d but not year to date", () => {
    expect(accountSummary("30d").previous).not.toBeNull();
    expect(accountSummary("90d").previous).not.toBeNull();
    expect(accountSummary("ytd").previous).toBeNull();
  });

  it("chart series sums match the headline totals", () => {
    const series = dailySeries("30d");
    const total = accountSummary("30d").current;
    expect(Math.abs(series.reduce((s, p) => s + p.spend, 0) - total.spend)).toBeLessThan(series.length);
  });

  it("is deterministic", () => {
    expect(accountSummary("30d").current).toEqual(accountSummary("30d").current);
  });

  it("falls back to 30d for unknown ranges", () => {
    expect(parseRange("nonsense")).toBe("30d");
    expect(parseRange(undefined)).toBe("30d");
    expect(parseRange("90d")).toBe("90d");
  });

  it("month budgets project from the pace so far", () => {
    for (const b of monthBudgets()) expect(b.projected).toBeCloseTo((b.spent / 10) * 31, 5);
  });
});
