import { describe, expect, it } from "vitest";
import { parseCsv, decodeBytes } from "../csv";
import { parseImport } from "../schemas";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes and CRLF", () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([["a", "b"], ["x, y", 'say "hi"']]);
  });
  it("detects tab delimiters and strips the BOM", () => {
    const rows = parseCsv("﻿Day\tClicks\n2026-01-01\t5\n");
    expect(rows[1]).toEqual(["2026-01-01", "5"]);
  });
  it("decodes UTF-16 exports", () => {
    const text = "Day\tClicks\n";
    const buf = new Uint8Array(2 + text.length * 2);
    buf.set([0xff, 0xfe]);
    for (let i = 0; i < text.length; i++) buf[2 + i * 2] = text.charCodeAt(i);
    expect(decodeBytes(buf.buffer)).toBe(text);
  });
});

describe("parseImport", () => {
  it("reads a Google Ads campaign report with a title preamble and a total row", () => {
    const csv = [
      "Campaign report",
      "December 1, 2026 - December 2, 2026",
      "Day,Campaign,Impressions,Clicks,Cost,Conversions,Conv. value",
      '2026-12-01,Brand Search,"1,000",120,$150.50,9,"1,080.00"',
      "2026-12-02,Brand Search,900,100,$120.00,7,840",
      "Total: Account,--,1900,220,270.50,16,1920",
    ].join("\n");
    const r = parseImport("ads_campaigns", csv);
    expect(r.missing).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ date: "2026-12-01", campaign: "Brand Search", impressions: 1000, clicks: 120, spend: 150.5, conversions: 9, value: 1080 });
  });

  it("sums duplicate day + campaign rows so an upsert never sees a key twice", () => {
    const csv = "Day,Campaign,Clicks,Cost\n2026-12-01,A,5,10\n2026-12-01,a,7,2.5\n";
    const r = parseImport("ads_campaigns", csv);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ clicks: 12, spend: 12.5 });
  });

  it("reports missing required columns", () => {
    const r = parseImport("ads_campaigns", "Foo,Bar\n1,2\n");
    expect(r.rows).toHaveLength(0);
    expect(r.missing).toContain("Campaign");
  });

  it("skips invalid rows with a readable message", () => {
    const r = parseImport("expenses", "Date,Category,Amount\n2026-12-01,Tools,40\nnot-a-date,Tools,40\n2026-12-03,Tools,abc\n");
    expect(r.rows).toHaveLength(1);
    expect(r.skipped).toBe(2);
    expect(r.errors[0]).toContain("Date");
  });

  it("reads GA4 daily totals with YYYYMMDD dates", () => {
    const r = parseImport("analytics_daily", "Date,Sessions,Total users,Engaged sessions,Key events\n20261201,1200,900,700,34\n");
    expect(r.rows[0]).toMatchObject({ date: "2026-12-01", sessions: 1200, users: 900, engaged: 700, conversions: 34 });
  });

  it("accepts US dates and currency symbols for expenses", () => {
    const r = parseImport("expenses", "Date,Category,Vendor,Amount\n12/3/2026,Agency,Northlight,\"$4,500.00\"\n");
    expect(r.rows[0]).toMatchObject({ date: "2026-12-03", category: "Agency", vendor: "Northlight", amount: 4500 });
  });
});
