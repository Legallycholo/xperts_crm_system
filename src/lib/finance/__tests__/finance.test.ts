import { describe, expect, it } from "vitest";
import { normalizeCategory, parseMethod } from "../categories";
import { csvCell, toCsv } from "../csv";
import { isTimeZone, lastYear, matchingSpan, monthsBack, parsePeriod, periodContaining, shiftPeriod, spanDays, spanSoFar, todayIn } from "../periods";
import { sampleLines } from "../sample";
import { atThisPace, monthlyTrend, summarize, type FinanceLine } from "../summary";

const TODAY = "2026-12-23";
const line = (month: string, kind: FinanceLine["kind"], label: string, amount: number): FinanceLine => ({ month, kind, label, amount, entries: 1 });

describe("periods", () => {
  it("reads months, quarters and years and falls back to this month", () => {
    expect(parsePeriod("2026-Q1", TODAY)).toMatchObject({ kind: "quarter", start: "2026-01-01", end: "2026-03-31", label: "Q1 2026" });
    expect(parsePeriod("2024-02", TODAY)).toMatchObject({ start: "2024-02-01", end: "2024-02-29" });
    expect(parsePeriod("2025", TODAY)).toMatchObject({ kind: "year", start: "2025-01-01", end: "2025-12-31" });
    for (const bad of [undefined, "", "2026-13", "2026-Q5", "2027-01", "1999", "x"]) expect(parsePeriod(bad, TODAY).key).toBe("2026-12");
  });
  it("crosses year ends", () => {
    expect(shiftPeriod(parsePeriod("2026-Q1", TODAY), -1).key).toBe("2025-Q4");
    expect(shiftPeriod(parsePeriod("2025-12", TODAY), 1).key).toBe("2026-01");
    expect(lastYear(parsePeriod("2026-Q1", TODAY)).key).toBe("2025-Q1");
    expect(monthsBack("2026-02-10", 4)).toEqual(["2025-11-01", "2025-12-01", "2026-01-01", "2026-02-01"]);
  });
  it("compares a running period with the same number of days", () => {
    const dec = parsePeriod("2026-12", TODAY);
    expect(spanSoFar(dec, TODAY)).toEqual({ start: "2026-12-01", end: TODAY });
    expect(matchingSpan(dec, shiftPeriod(dec, -1), TODAY)).toEqual({ start: "2026-11-01", end: "2026-11-23" });
    const mar31 = "2026-03-30";
    const mar = periodContaining("month", mar31);
    expect(matchingSpan(mar, shiftPeriod(mar, -1), mar31).end).toBe("2026-02-28");
  });
  it("compares a finished period with the whole other period", () => {
    const q3 = parsePeriod("2026-Q3", TODAY);
    expect(matchingSpan(q3, lastYear(q3), TODAY)).toEqual({ start: "2025-07-01", end: "2025-09-30" });
    expect(spanDays(q3)).toBe(92);
  });
  it("uses the company's own calendar day at month edges", () => {
    const evening = new Date("2027-01-01T03:30:00Z");
    expect(todayIn("America/New_York", evening)).toBe("2026-12-31");
    expect(todayIn("UTC", evening)).toBe("2027-01-01");
    expect(todayIn("Not/AZone", evening)).toBe("2027-01-01");
    expect(isTimeZone("America/Chicago")).toBe(true);
    expect(isTimeZone("Mars/Base")).toBe(false);
  });
});

describe("summary", () => {
  it("is money in minus every cost", () => {
    const s = summarize([line("2026-12-01", "income", "cash", 1000.1), line("2026-12-01", "income", "check", 499.9), line("2026-12-01", "cost", "Labor", 600), line("2026-12-01", "ad_spend", "Google Ads", 150)]);
    expect(s).toMatchObject({ income: 1500, costs: 750, profit: 750, margin: 0.5, adSpend: 150, incomePerAdDollar: 10, hasCosts: true, notCounted: [] });
  });
  it("counts ad spend once, month by month and per platform", () => {
    const s = summarize([
      line("2026-10-01", "cost", "google ads", 300), // no account data yet: the typed-in bill counts
      line("2026-11-01", "cost", "Google Ads", 400), // account data exists: shown, not added
      line("2026-11-01", "ad_spend", "Google Ads", 410),
      line("2026-11-01", "cost", "Facebook ads", 90), // a different platform still counts
    ]);
    expect(s.costs).toBe(800);
    expect(s.adSpend).toBe(800);
    expect(s.notCounted).toEqual([{ label: "Google Ads", amount: 400 }]);
  });
  it("handles a loss, no income and no costs without dividing by zero", () => {
    expect(summarize([line("2026-01-01", "cost", "Labor", 10)])).toMatchObject({ profit: -10, margin: null, incomePerAdDollar: null });
    expect(summarize([line("2026-01-01", "income", "cash", 10)]).hasCosts).toBe(false);
    expect(summarize([])).toMatchObject({ income: 0, costs: 0, profit: 0 });
  });
  it("adds up: months of a trend equal the total", () => {
    const lines = sampleLines({ start: "2026-01-01", end: "2026-12-31" });
    const trend = monthlyTrend(lines, monthsBack("2026-12-31", 12));
    expect(trend).toHaveLength(12);
    expect(trend.reduce((s, m) => s + m.profit, 0)).toBeCloseTo(summarize(lines).profit, 1);
  });
  it("only projects once there is a week of data", () => {
    expect(atThisPace(100, 3, 30)).toBeNull();
    expect(atThisPace(100, 10, 30)).toBe(300);
    expect(atThisPace(100, 30, 30)).toBeNull();
  });
});

describe("files", () => {
  it("neutralizes spreadsheet formulas and quotes commas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell('Bob "B", Inc')).toBe('"Bob ""B"", Inc"');
    expect(toCsv([["a", -5]])).toBe("a,-5\r\n");
  });
  it("folds common names into the standard categories", () => {
    expect(normalizeCategory(" payroll ")).toBe("Labor");
    expect(normalizeCategory("GOOGLE ADS")).toBe("Google Ads");
    expect(normalizeCategory("Uniforms")).toBe("Uniforms");
    expect(parseMethod("Check")).toBe("check");
    expect(parseMethod("wire")).toBe("other");
  });
});
