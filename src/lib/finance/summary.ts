import { safeDiv } from "../metrics";
import { AD_PLATFORM_LABELS } from "./categories";

/** One total from the database: a month, what it is, and how much. */
export type FinanceLine = { month: string; kind: "income" | "cost" | "ad_spend"; label: string; amount: number; entries: number };

export type LabelTotal = { label: string; amount: number };
export type FinanceSummary = {
  income: number;
  incomeBy: LabelTotal[];
  costs: number;
  costsBy: LabelTotal[];
  adSpend: number;
  /** Ad bills typed in for a month where the ad account already reports the spend. Shown, never added again. */
  notCounted: LabelTotal[];
  profit: number;
  /** Profit as a share of money in. Null when there was no income. */
  margin: number | null;
  /** Total money in per ad dollar. Null without ad spend. */
  incomePerAdDollar: number | null;
  /** False when nobody recorded a cost, so "profit" is really just income. */
  hasCosts: boolean;
};

const cents = (n: number) => Math.round(n * 100) / 100;
const adLabel = (label: string) => AD_PLATFORM_LABELS.find((a) => a.toLowerCase() === label.toLowerCase());

function totals(map: Map<string, number>): LabelTotal[] {
  return [...map].map(([label, amount]) => ({ label, amount: cents(amount) })).sort((a, b) => b.amount - a.amount);
}

export function summarize(lines: FinanceLine[]): FinanceSummary {
  const fromAccount = new Set(lines.filter((l) => l.kind === "ad_spend").map((l) => `${l.month}|${l.label}`));
  const income = new Map<string, number>();
  const costs = new Map<string, number>();
  const skipped = new Map<string, number>();
  const add = (m: Map<string, number>, label: string, amount: number) => m.set(label, (m.get(label) ?? 0) + amount);
  let adSpend = 0;

  for (const l of lines) {
    if (l.kind === "income") {
      add(income, l.label, l.amount);
      continue;
    }
    const platform = adLabel(l.label);
    if (l.kind === "cost" && platform && fromAccount.has(`${l.month}|${platform}`)) {
      add(skipped, platform, l.amount);
      continue;
    }
    add(costs, platform ?? l.label, l.amount);
    if (platform) adSpend += l.amount;
  }

  const sum = (m: Map<string, number>) => cents([...m.values()].reduce((s, v) => s + v, 0));
  const moneyIn = sum(income);
  const moneyOut = sum(costs);
  const profit = cents(moneyIn - moneyOut);
  return {
    income: moneyIn,
    incomeBy: totals(income),
    costs: moneyOut,
    costsBy: totals(costs),
    adSpend: cents(adSpend),
    notCounted: totals(skipped),
    profit,
    margin: moneyIn > 0 ? safeDiv(profit, moneyIn) : null,
    incomePerAdDollar: adSpend > 0 ? safeDiv(moneyIn, adSpend) : null,
    hasCosts: costs.size > 0,
  };
}

export type MonthPoint = { month: string; label: string; income: number; costs: number; profit: number };

/** One point per month, including empty ones, for the trend chart. */
export function monthlyTrend(lines: FinanceLine[], months: string[]): MonthPoint[] {
  return months.map((month) => {
    const s = summarize(lines.filter((l) => l.month === month));
    const label = new Date(`${month}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
    return { month, label, income: s.income, costs: s.costs, profit: s.profit };
  });
}

/** Straight-line estimate for a running period. Null in the first week, when a day or two would swing it wildly. */
export function atThisPace(value: number, daysSoFar: number, daysTotal: number): number | null {
  return daysSoFar < 7 || daysSoFar >= daysTotal ? null : cents((value / daysSoFar) * daysTotal);
}
