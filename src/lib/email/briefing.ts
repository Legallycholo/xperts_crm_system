import { addDays, type DateSpan } from "../finance/periods";
import type { FinanceSummary } from "../finance/summary";
import { formatCurrency, formatNumber, pctChange } from "../metrics";

/** The Monday of the week a day is in. */
export function mondayOf(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** Monday, or Tuesday when Monday's run was missed. Never twice in one week. */
export const briefingDue = (today: string, lastSent: string | null) => {
  const monday = mondayOf(today);
  return today <= addDays(monday, 1) && (!lastSent || lastSent < monday);
};

/** Last Monday to Sunday, and the week before it. */
export function lastWeeks(today: string): { week: DateSpan; before: DateSpan } {
  const monday = mondayOf(today);
  return { week: { start: addDays(monday, -7), end: addDays(monday, -1) }, before: { start: addDays(monday, -14), end: addDays(monday, -8) } };
}

export type BriefingData = {
  company: string;
  week: DateSpan;
  money: { now: FinanceSummary; before: FinanceSummary } | null;
  month: { label: string; summary: FinanceSummary } | null;
  newContacts: { now: number; before: number };
  ads: string | null;
  waiting: { subject: string }[];
  link: string;
};

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const change = (now: number, before: number) => {
  const c = pctChange(now, before);
  return c === null ? "" : ` (${c >= 0 ? "up" : "down"} ${Math.abs(Math.round(c * 100))}% from the week before)`;
};
/** Names typed by people go in one line, so they cannot fake extra lines in the email. */
export const oneLine = (s: string, max = 160) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim().slice(0, max);

/** The weekly email. Totals only: no customer names, emails or phone numbers. */
export function briefingEmail(d: BriefingData): { subject: string; text: string } {
  const parts = [`${oneLine(d.company)}, ${day(d.week.start)} to ${day(d.week.end)}`];
  if (d.money) {
    const { now, before } = d.money;
    parts.push(["MONEY LAST WEEK", `Came in: ${formatCurrency(now.income)}${change(now.income, before.income)}`, `Ads: ${formatCurrency(now.adSpend)}${change(now.adSpend, before.adSpend)}`, `All costs: ${formatCurrency(now.costs)}`].join("\n"));
  }
  if (d.month) parts.push([d.month.label.toUpperCase() + " SO FAR", `Came in: ${formatCurrency(d.month.summary.income)}`, d.month.summary.hasCosts ? `Profit: ${formatCurrency(d.month.summary.profit)}` : "Profit: not known, no costs are recorded yet"].join("\n"));
  parts.push(`NEW CUSTOMERS AND LEADS SAVED\n${formatNumber(d.newContacts.now)}${change(d.newContacts.now, d.newContacts.before)}`);
  if (d.ads) parts.push(`GOOGLE\n${oneLine(d.ads, 1200)}`);
  if (d.waiting.length) parts.push(["WAITING FOR YOUR DECISION", ...d.waiting.slice(0, 5).map((x) => `- ${oneLine(x.subject)}`)].join("\n"));
  parts.push(`Open the board: ${d.link}`, `You get this because you turned it on. Turn it off here: ${d.link}/settings`);
  return { subject: `Your week: ${oneLine(d.company, 80)}`, text: parts.join("\n\n") };
}

export function alertsEmail(company: string, alerts: { title: string; body: string }[], link: string): { subject: string; text: string } {
  const first = oneLine(alerts[0].title, 90);
  return {
    subject: alerts.length === 1 ? first : `${first} and ${alerts.length - 1} more`,
    text: [oneLine(company), ...alerts.slice(0, 10).map((a) => `${oneLine(a.title).toUpperCase()}\n${oneLine(a.body, 600)}`), `Open the board: ${link}/agents`, `You get this because you turned it on. Turn it off here: ${link}/settings`].join("\n\n"),
  };
}
