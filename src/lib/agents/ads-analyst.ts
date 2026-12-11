import { cpa, cpc, formatCurrency, formatCurrencyCents, formatMultiple, formatPercent, roas, safeDiv, sumTotals } from "../metrics";
import { campaignSummaries, deviceSplit, locationSplit } from "../data/compute";
import type { RangeKey } from "../data/ranges";
import { RANGES } from "../data/ranges";
import type { Dataset } from "../data/types";
import type { Finding } from "./types";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Looks for waste: spend with no results, expensive clicks that do not pay back, weak devices and locations. */
export function adsAnalyst(ds: Dataset, range: RangeKey): Finding[] {
  const label = RANGES.find((r) => r.key === range)!.longLabel.toLowerCase();
  const summaries = campaignSummaries(ds, range).filter((s) => s.current.spend > 0);
  const total = sumTotals(summaries.map((s) => s.current));
  const accountCpc = cpc(total.spend, total.clicks);
  const accountRoas = roas(total.revenue, total.spend);
  const findings: (Finding & { weight: number })[] = [];

  for (const { campaign, current: c } of summaries) {
    if (c.conversions === 0 && c.spend >= Math.max(100, total.spend * 0.03)) {
      findings.push({
        kind: "finding",
        subject: `${campaign.name}: spend with no conversions`,
        body: `${formatCurrency(c.spend)} was spent over ${label} and produced ${c.clicks} clicks but no conversions. Check targeting and conversion tracking before spending more.`,
        figures: { spend: r2(c.spend), clicks: c.clicks, conversions: 0, range },
        weight: c.spend,
      });
      continue;
    }
    const campaignCpc = cpc(c.spend, c.clicks);
    const r = roas(c.revenue, c.spend);
    if (c.clicks >= 100 && accountCpc > 0 && campaignCpc >= accountCpc * 1.5 && r < accountRoas) {
      findings.push({
        kind: "finding",
        subject: `${campaign.name}: expensive clicks that return less`,
        body: `Each click costs ${formatCurrencyCents(campaignCpc)} against ${formatCurrencyCents(accountCpc)} account-wide, and the return is ${formatMultiple(r)} vs ${formatMultiple(accountRoas)}. Tighten keywords or lower bids.`,
        figures: { costPerClick: r2(campaignCpc), accountCostPerClick: r2(accountCpc), roas: r2(r), accountRoas: r2(accountRoas), range },
        weight: c.spend,
      });
    }
  }

  // Devices: a device whose cost per conversion is at least 1.5x the best device with real volume.
  const devices = deviceSplit(ds, range).filter((d) => d.conversions >= 5 && d.spend > 0);
  if (devices.length >= 2) {
    const best = devices.reduce((a, b) => (cpa(a.spend, a.conversions) <= cpa(b.spend, b.conversions) ? a : b));
    for (const d of devices) {
      const ratio = safeDiv(cpa(d.spend, d.conversions), cpa(best.spend, best.conversions));
      if (d !== best && ratio >= 1.5) {
        findings.push({
          kind: "finding",
          subject: `${d.label}: ${formatCurrencyCents(cpa(d.spend, d.conversions))} per conversion`,
          body: `${d.label} costs ${ratio.toFixed(1)}x as much per conversion as ${best.label} (${formatCurrencyCents(cpa(best.spend, best.conversions))}). Consider a lower bid adjustment on ${d.label.toLowerCase()}.`,
          figures: { costPerConversion: r2(cpa(d.spend, d.conversions)), bestDevice: best.label, bestCostPerConversion: r2(cpa(best.spend, best.conversions)), range },
          weight: d.spend,
        });
      }
    }
  }

  // Locations: at least 8% of spend but under half of that share of conversions.
  const locations = locationSplit(ds, range).filter((l) => l.label !== "Other" && l.label !== "Other states");
  const locSpend = locations.reduce((s, l) => s + l.spend, 0);
  const locConv = locations.reduce((s, l) => s + l.conversions, 0);
  if (locSpend > 0 && locConv >= 10) {
    for (const l of locations) {
      const spendShare = l.spend / locSpend;
      const convShare = l.conversions / locConv;
      if (spendShare >= 0.08 && convShare < spendShare * 0.5) {
        findings.push({
          kind: "finding",
          subject: `${l.label}: ${formatPercent(spendShare, 0)} of spend, ${formatPercent(convShare, 0)} of conversions`,
          body: `${l.label} takes ${formatCurrency(l.spend)} but delivers a much smaller share of conversions. Test a lower bid or exclude it.`,
          figures: { spend: r2(l.spend), spendShare: r2(spendShare), conversionShare: r2(convShare), range },
          weight: l.spend,
        });
      }
    }
  }

  return findings.sort((a, b) => b.weight - a.weight).slice(0, 8).map((x) => ({ kind: x.kind, subject: x.subject, body: x.body, figures: x.figures }));
}
