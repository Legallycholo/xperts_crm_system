import { formatCurrency, roas, sumTotals } from "../metrics";
import { campaignSummaries, monthBudgets, monthInfo } from "../data/compute";
import type { RangeKey } from "../data/ranges";
import { RANGES } from "../data/ranges";
import type { Dataset } from "../data/types";
import { recommendations } from "../recommendations";
import type { Finding } from "./types";

/** Ranks campaigns by return on ad spend against the account average and says where budget should move. */
export function budgetAdvisor(ds: Dataset, range: RangeKey): Finding[] {
  const recs = recommendations(ds, range).filter((r) => r.action !== "hold");
  const label = RANGES.find((r) => r.key === range)!.longLabel.toLowerCase();
  const total = sumTotals(campaignSummaries(ds, range).map((s) => s.current));
  const accountRoas = roas(total.revenue, total.spend);
  const pace = new Map(monthBudgets(ds).filter((b) => b.campaignId).map((b) => [b.campaignId!, b]));
  const month = monthInfo(ds);

  return recs.map((r) => {
    const budget = pace.get(r.campaign.id);
    let note = "";
    if (r.action === "increase" && budget && budget.projected > budget.budget) note = ` It is already on pace to use ${formatCurrency(budget.projected)} of its ${formatCurrency(budget.budget)} ${month.label} budget, so raise the cap before it runs out.`;
    if (r.action === "increase" && budget && budget.projected <= budget.budget) note = ` It has room: on pace for ${formatCurrency(budget.projected)} of a ${formatCurrency(budget.budget)} budget.`;
    return {
      kind: r.action,
      subject: r.campaign.name,
      body: `${r.reason} Based on ${label}.${note}`,
      figures: { roas: round(r.roas), accountRoas: round(accountRoas), costPerConversion: round(r.cpa), spend: round(r.spend), range },
    };
  });
}

const round = (n: number) => Math.round(n * 100) / 100;
