export type Totals = {
  spend: number;
  clicks: number;
  impressions: number;
  conversions: number;
  revenue: number;
};

export const GROSS_MARGIN = 0.55;

export function safeDiv(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

export const roas = (revenue: number, spend: number) => safeDiv(revenue, spend);
export const cpa = (spend: number, conversions: number) => safeDiv(spend, conversions);
export const ctr = (clicks: number, impressions: number) => safeDiv(clicks, impressions);
export const cpc = (spend: number, clicks: number) => safeDiv(spend, clicks);
export const conversionRate = (conversions: number, clicks: number) => safeDiv(conversions, clicks);

export function pctChange(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined || previous === 0) return null;
  return (current - previous) / previous;
}

export function projectSpend(spendToDate: number, daysElapsed: number, daysInPeriod: number): number {
  return daysElapsed === 0 ? 0 : (spendToDate / daysElapsed) * daysInPeriod;
}

export function grossProfitAfterSpend(revenue: number, spend: number, margin = GROSS_MARGIN): number {
  return revenue * margin - spend;
}

export function sumTotals(items: Totals[]): Totals {
  return items.reduce<Totals>(
    (acc, t) => ({
      spend: acc.spend + t.spend,
      clicks: acc.clicks + t.clicks,
      impressions: acc.impressions + t.impressions,
      conversions: acc.conversions + t.conversions,
      revenue: acc.revenue + t.revenue,
    }),
    { spend: 0, clicks: 0, impressions: 0, conversions: 0, revenue: 0 },
  );
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdCompact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const numCompact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export const formatCurrency = (v: number) => usd.format(v);
export const formatCurrencyCents = (v: number) => usdCents.format(v);
export const formatCurrencyCompact = (v: number) => usdCompact.format(v);
export const formatNumber = (v: number) => num.format(v);
export const formatNumberCompact = (v: number) => numCompact.format(v);
export const formatPercent = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;
export const formatMultiple = (v: number) => `${v.toFixed(2)}x`;
