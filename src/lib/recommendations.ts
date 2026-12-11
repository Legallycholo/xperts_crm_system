import { campaignSummaries, type Campaign, type RangeKey } from "./mock-data";
import { cpa, formatCurrencyCents, formatMultiple, roas, sumTotals } from "./metrics";

export type Action = "increase" | "hold" | "reduce";

export type Recommendation = {
  campaign: Campaign;
  action: Action;
  roas: number;
  cpa: number;
  spend: number;
  reason: string;
};

/** Rule-based sample logic. Real AI agents replace this in Phase 3. */
export function recommendations(range: RangeKey): Recommendation[] {
  const summaries = campaignSummaries(range);
  const total = sumTotals(summaries.map((s) => s.current));
  const accountRoas = roas(total.revenue, total.spend);
  const accountCpa = cpa(total.spend, total.conversions);

  return summaries
    .map(({ campaign, current }) => {
      const r = roas(current.revenue, current.spend);
      const c = cpa(current.spend, current.conversions);
      const ratio = accountRoas === 0 ? 1 : r / accountRoas;
      const action: Action = ratio >= 1.2 ? "increase" : ratio <= 0.8 ? "reduce" : "hold";
      const reason = `Return on ad spend ${formatMultiple(r)} vs ${formatMultiple(accountRoas)} account average; cost per conversion ${formatCurrencyCents(c)} vs ${formatCurrencyCents(accountCpa)}.`;
      return { campaign, action, roas: r, cpa: c, spend: current.spend, reason };
    })
    .sort((a, b) => b.roas - a.roas);
}
