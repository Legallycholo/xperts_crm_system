import { advice, RESULT_LABELS, type AdView } from "../facebook/summary";
import { lastYear, periodContaining, shiftPeriod } from "../finance/periods";
import { summarize, type FinanceLine } from "../finance/summary";
import { formatCurrency, formatCurrencyCents, formatNumber, formatPercent } from "../metrics";
import type { Finding } from "./types";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Which Facebook ads to copy, refresh or stop. */
export function creativeAnalyst(ads: AdView[], rangeLabel: string): Finding[] {
  const one = (a: AdView, kind: Finding["kind"]): Finding => {
    const label = RESULT_LABELS[a.result_type].one;
    const numbers = a.costPerResult === null ? `${formatCurrency(a.totals.spend)} spent without a ${label}` : `${formatCurrencyCents(a.costPerResult)} per ${label}${a.peerCost ? ` against ${formatCurrencyCents(a.peerCost)} on average` : ""}, ${formatCurrency(a.totals.spend)} spent`;
    return { kind, subject: a.name, body: `${numbers} in the ${rangeLabel}. ${advice(a)}`, figures: { spend: r2(a.totals.spend), results: r2(a.totals.results), costPerResult: a.costPerResult === null ? "none" : r2(a.costPerResult) } };
  };
  const running = ads.filter((a) => a.status === "ACTIVE" || a.status === "UNKNOWN");
  const winners = running.filter((a) => a.verdict === "winner" && !a.tired).slice(0, 3);
  const tired = running.filter((a) => a.tired).slice(0, 3);
  const weak = running.filter((a) => a.verdict === "weak" && !a.tired).sort((a, b) => b.totals.spend - a.totals.spend).slice(0, 3);
  return [...winners.map((a) => one(a, "increase")), ...tired.map((a) => one(a, "finding")), ...weak.map((a) => one(a, "reduce"))];
}

export type Channel = { name: string; spend: number; leads: number };
/** Never suggest moving more than this share of a channel's spend at once. */
const MAX_MOVE = 0.2;
const MIN_LEADS = 5;

/** Google against Facebook on cost per lead, with a small, careful move. */
export function channelAdvisor(channels: Channel[], rangeLabel: string): Finding[] {
  const usable = channels.filter((c) => c.spend > 0 && c.leads >= MIN_LEADS).map((c) => ({ ...c, cost: c.spend / c.leads })).sort((a, b) => a.cost - b.cost);
  if (usable.length < 2) return [];
  const best = usable[0];
  const worst = usable.at(-1)!;
  const line = usable.map((c) => `${c.name}: ${formatCurrencyCents(c.cost)} per lead (${formatNumber(c.leads)} leads, ${formatCurrency(c.spend)})`).join("; ");
  const figures = Object.fromEntries(usable.flatMap((c) => [[`${c.name} spend`, r2(c.spend)], [`${c.name} leads`, r2(c.leads)]]));
  const caution = "Each platform counts leads its own way, so check how many turn into jobs before moving more.";
  if (worst.cost < best.cost * 1.25) return [{ kind: "hold", subject: `${best.name} and ${worst.name} cost about the same per lead`, body: `In the ${rangeLabel}, ${line}. No reason to move budget. ${caution}`, figures }];
  const move = Math.round((worst.spend * MAX_MOVE) / 10) * 10;
  const extra = Math.floor(move / best.cost - move / worst.cost);
  if (move < 20 || extra < 1) return [];
  const confidence = Math.min(best.leads, worst.leads) >= 30 ? "medium" : "low";
  return [{ kind: "increase", subject: `Try moving ${formatCurrency(move)} from ${worst.name} to ${best.name}`, body: `In the ${rangeLabel}, ${line}. If costs hold, that is about ${formatNumber(extra)} more leads for the same money. Confidence: ${confidence}. ${caution}`, figures: { ...figures, move, extraLeads: extra } }];
}

const PLATFORM = [
  { name: "Google", test: /google|gclid|adwords/i },
  { name: "Facebook", test: /facebook|instagram|\bmeta\b|\bfb\b|\big\b/i },
];
export type SourceQuality = { source: string; contacts: number; paying: number; income: number };

/** Which sources bring people who pay, not only people who ask. */
export function leadQualityAnalyst(rows: SourceQuality[], channels: Channel[]): Finding[] {
  const grouped = new Map<string, SourceQuality>();
  for (const r of rows) {
    const paid = /cpc|ppc|paid|ads?\b|lead form/i.test(r.source);
    const platform = paid ? PLATFORM.find((p) => p.test.test(r.source)) : undefined;
    const source = platform ? `${platform.name} ads` : r.source;
    const g = grouped.get(source) ?? { source, contacts: 0, paying: 0, income: 0 };
    grouped.set(source, { source, contacts: g.contacts + r.contacts, paying: g.paying + r.paying, income: g.income + r.income });
  }
  const list = [...grouped.values()].filter((g) => g.contacts >= MIN_LEADS).map((g) => ({ ...g, rate: g.paying / g.contacts })).sort((a, b) => b.rate - a.rate || b.income - a.income);
  const total = list.reduce((s, g) => s + g.paying, 0);
  if (list.length < 2 || total < 3) return [];
  const say = (g: (typeof list)[number]) => {
    const channel = channels.find((c) => g.source === `${c.name} ads`);
    return `${g.source}: ${g.paying} of ${g.contacts} became paying customers (${formatPercent(g.rate, 0)}), ${formatCurrency(g.income)} paid${channel && g.paying ? `, about ${formatCurrency(channel.spend / g.paying)} of ads per paying customer` : ""}`;
  };
  const figures = Object.fromEntries(list.slice(0, 5).flatMap((g) => [[`${g.source} contacts`, g.contacts], [`${g.source} paying`, g.paying]]));
  return [{ kind: "finding", subject: `${list[0].source} brings the leads most likely to pay`, body: `${list.slice(0, 4).map(say).join(". ")}. Counts only contacts saved in Customers, and payments that are matched to them.`.slice(0, 1900), figures }];
}

/** A first draft for next quarter from the company's own history. */
export function quarterPlanner(lines: FinanceLine[], today: string): Finding[] {
  const next = shiftPeriod(periodContaining("quarter", today), 1);
  const month = periodContaining("month", today);
  const at = (back: number) => shiftPeriod(month, -back).start;
  const of = (months: string[]) => summarize(lines.filter((l) => months.includes(l.month)));
  const income = (m: string) => of([m]).income;
  // Whole months only: the running month would look like a bad one.
  const recentMonths = [3, 2, 1].map(at);
  const recent = of(recentMonths);
  if (recentMonths.some((m) => income(m) <= 0)) return [];

  const lastYearStart = lastYear(next).start;
  const sameSeason = [0, 1, 2].map((i) => shiftPeriod(periodContaining("month", lastYearStart), i).start);
  const recentYearAgo = [15, 14, 13].map(at);
  const seasonKnown = [...sameSeason, ...recentYearAgo].every((m) => income(m) > 0);
  // Growth is capped both ways, so one unusual quarter cannot produce a wild plan.
  const growth = seasonKnown ? Math.min(1.5, Math.max(0.5, recent.income / of(recentYearAgo).income)) : 1;
  const expected = seasonKnown ? of(sameSeason).income * growth : recent.income;
  const spread = seasonKnown ? 0.15 : 0.3;
  const round = (n: number) => Math.round(n / 100) * 100;
  const low = round(expected * (1 - spread));
  const high = round(expected * (1 + spread));

  const year = of(Array.from({ length: 12 }, (_, i) => at(i + 1)));
  const adShare = year.income > 0 ? year.adSpend / year.income : 0;
  const adBudget = Math.round((expected * adShare) / 50) * 50;
  const basis = seasonKnown
    ? `Based on the same months last year (${formatCurrency(of(sameSeason).income)}) and how the last 3 months compare with a year earlier (${formatPercent(growth - 1, 0)} change)`
    : "Based only on the last 3 full months. There is no full year of records yet, so the busy and slow seasons are not included";
  const ads = adBudget > 0 ? ` At your usual share of income (${formatPercent(adShare, 0)}), that allows about ${formatCurrency(adBudget)} for ads, or ${formatCurrency(adBudget / 3)} a month.` : "";
  const costs = recent.hasCosts ? "" : " No costs were recorded in the last 3 months, so profit cannot be planned yet.";
  return [{ kind: "plan", subject: `Draft plan for ${next.label}`, body: `Expect ${formatCurrency(low)} to ${formatCurrency(high)} coming in.${ads} ${basis}.${costs} This is an estimate to discuss, not a promise.`, figures: { low, high, adBudget, growth: r2(growth), usesLastYear: seasonKnown ? "yes" : "no" } }];
}
