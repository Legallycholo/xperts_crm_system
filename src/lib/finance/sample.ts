import type { FinanceLine } from "./summary";
import { spanDays, type DateSpan } from "./periods";

/** Illustrative pressure-washing year (spring and summer peaks, quiet winter), shown only until something real is recorded. */
const SEASON = [0.45, 0.5, 0.8, 1.15, 1.35, 1.4, 1.3, 1.2, 1.05, 0.9, 0.65, 0.5];
const INCOME: [string, number][] = [["cash", 3200], ["check", 5400], ["stripe", 15300]];
const COSTS: [string, number, number][] = [
  // label, fixed per month, part that follows the season
  ["Labor", 2200, 5200],
  ["Chemicals and supplies", 150, 950],
  ["Fuel and vehicles", 250, 780],
  ["Equipment and repairs", 200, 420],
  ["Insurance and licenses", 480, 0],
  ["Software and phone", 210, 0],
  ["Other marketing", 300, 150],
  ["Stripe fees", 0, 450],
];

export function sampleLines(span: DateSpan): FinanceLine[] {
  const out: FinanceLine[] = [];
  let month = `${span.start.slice(0, 7)}-01`;
  while (month <= span.end) {
    const [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
    const monthEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const part = spanDays({ start: month > span.start ? month : span.start, end: monthEnd < span.end ? monthEnd : span.end }) / Number(monthEnd.slice(8));
    const growth = 1 + (y - 2026) * 0.18 + (m - 6) * 0.01;
    const push = (kind: FinanceLine["kind"], label: string, amount: number) => out.push({ month, kind, label, amount: Math.round(amount * part * 100) / 100, entries: 1 });
    for (const [label, base] of INCOME) push("income", label, base * SEASON[m - 1] * growth);
    for (const [label, fixed, seasonal] of COSTS) push("cost", label, fixed + seasonal * SEASON[m - 1] * growth);
    push("ad_spend", "Google Ads", (700 + 1500 * SEASON[m - 1]) * growth);
    month = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  }
  return out;
}
