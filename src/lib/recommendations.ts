import { cpa, formatCurrencyCents, formatMultiple, roas, sumTotals } from "./metrics";
import { campaignSummaries } from "./data/compute";
import type { RangeKey } from "./data/ranges";
import type { Campaign, Dataset } from "./data/types";

export type Action = "increase" | "hold" | "reduce";

export type Recommendation = {
  campaign: Campaign;
  action: Action;
  roas: number;
  cpa: number;
  spend: number;
  reason: string;
};

/** Rule-based ranking: a campaign far above the account's return on ad spend gets more budget, far below gets less. */
export function recommendations(ds: Dataset, range: RangeKey): Recommendation[] {
  const summaries = campaignSummaries(ds, range).filter((s) => s.current.spend > 0);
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
