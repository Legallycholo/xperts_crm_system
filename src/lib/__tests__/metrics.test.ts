import { describe, expect, it } from "vitest";
import { cpa, cpc, conversionRate, ctr, grossProfitAfterSpend, pctChange, projectSpend, roas, safeDiv, sumTotals } from "../metrics";

describe("metrics", () => {
  it("divides safely", () => {
    expect(safeDiv(10, 0)).toBe(0);
    expect(safeDiv(10, 4)).toBe(2.5);
  });

  it("computes ad ratios from hand-checked values", () => {
    expect(roas(5000, 1000)).toBe(5);
    expect(cpa(1000, 40)).toBe(25);
    expect(ctr(50, 1000)).toBe(0.05);
    expect(cpc(500, 250)).toBe(2);
    expect(conversionRate(10, 200)).toBe(0.05);
    expect(roas(100, 0)).toBe(0);
  });

  it("computes percent change and handles a missing prior period", () => {
    expect(pctChange(120, 100)).toBeCloseTo(0.2);
    expect(pctChange(80, 100)).toBeCloseTo(-0.2);
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(5, null)).toBeNull();
  });

  it("projects month-end spend from the pace so far", () => {
    expect(projectSpend(1000, 10, 31)).toBeCloseTo(3100);
    expect(projectSpend(1000, 0, 31)).toBe(0);
  });

  it("computes gross profit after ad spend", () => {
    expect(grossProfitAfterSpend(10000, 3000, 0.5)).toBe(2000);
  });

  it("sums totals", () => {
    const t = { spend: 1, clicks: 2, impressions: 3, conversions: 4, revenue: 5 };
    expect(sumTotals([t, t])).toEqual({ spend: 2, clicks: 4, impressions: 6, conversions: 8, revenue: 10 });
  });
});
