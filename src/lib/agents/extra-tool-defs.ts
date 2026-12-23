import { RANGES } from "../data/ranges";

/** Read-only tools that need the database: company money, leads and Facebook. No names, emails or phone numbers. */
const range = { type: "object", properties: { range: { type: "string", enum: RANGES.map((r) => r.key), description: "7d, 30d, 90d or ytd (year to date). Defaults to 30d." } } } as const;

export const EXTRA_TOOL_DEFS = [
  { name: "get_finances", description: "The company's real money for a calendar month, quarter or year: money in (Stripe, cash, checks), all costs by category, ad spend and profit, compared with the period before and the same period last year. Use this for profit, income and expenses.", input_schema: { type: "object", properties: { period: { type: "string", description: "2026-12 for a month, 2026-Q4 for a quarter, 2026 for a year. Defaults to the current month." } } } },
  { name: "get_facebook_ads", description: "Facebook and Instagram ads: totals, and each ad's spend, results, cost per result, how many people stop and keep watching the video, and a verdict (winner, steady, weak, early).", input_schema: range },
  { name: "get_leads", description: "Leads from Google Ads and from the website by type and campaign, with cost per lead.", input_schema: range },
  { name: "get_lead_quality", description: "Per lead source: how many contacts came in, how many became paying customers and how much they paid.", input_schema: range },
] as const;

export type ExtraToolName = (typeof EXTRA_TOOL_DEFS)[number]["name"];
export const isExtraTool = (v: string): v is ExtraToolName => EXTRA_TOOL_DEFS.some((t) => t.name === v);
export type RunExtra = (name: ExtraToolName, input: unknown) => Promise<unknown>;
