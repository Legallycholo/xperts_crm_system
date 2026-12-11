import { MONTH, DATA_THROUGH, monthBudgets, accountSummary } from "./mock-data";
import { recommendations } from "./recommendations";
import { formatCurrency, formatMultiple, roas } from "./metrics";

export const SUGGESTED_QUESTIONS = [
  "Where should I spend next?",
  "Which campaign wastes the most money?",
  "Am I on budget this month?",
  "How is the account doing overall?",
] as const;

/** Canned answers computed from sample data. Live Claude-powered answers arrive in Phase 3. */
export function answerFor(question: string): string {
  const recs = recommendations("30d");
  const foot = `\n\nBased on sample data for the last 30 days, through ${DATA_THROUGH}.`;
  switch (question) {
    case SUGGESTED_QUESTIONS[0]: {
      const top = recs.filter((r) => r.action === "increase").slice(0, 3);
      if (top.length === 0) return `No campaign clearly stands out for more budget right now.${foot}`;
      return `Best candidates for more budget:\n${top.map((r) => `- ${r.campaign.name}: ${formatMultiple(r.roas)} return on ad spend`).join("\n")}${foot}`;
    }
    case SUGGESTED_QUESTIONS[1]: {
      const worst = [...recs].reverse().slice(0, 3);
      return `Weakest returns:\n${worst.map((r) => `- ${r.campaign.name}: ${formatMultiple(r.roas)} on ${formatCurrency(r.spend)} spent`).join("\n")}${foot}`;
    }
    case SUGGESTED_QUESTIONS[2]: {
      const rows = monthBudgets();
      const over = rows.filter((r) => r.projected > r.budget);
      const budget = rows.reduce((s, r) => s + r.budget, 0);
      const spent = rows.reduce((s, r) => s + r.spent, 0);
      return `${MONTH.label}: ${formatCurrency(spent)} spent of ${formatCurrency(budget)} after ${MONTH.daysElapsed} days. ${over.length === 0 ? "Every campaign is on pace to stay within budget." : `On pace to exceed budget: ${over.map((r) => r.campaign.name).join(", ")}.`}`;
    }
    case SUGGESTED_QUESTIONS[3]: {
      const { current } = accountSummary("30d");
      return `Last 30 days: ${formatCurrency(current.spend)} spent, ${formatCurrency(current.revenue)} attributed revenue, ${formatMultiple(roas(current.revenue, current.spend))} return on ad spend.${foot}`;
    }
    default:
      return "Free-form questions need the live AI agents, which arrive in Phase 3. For now, try one of the suggested questions.";
  }
}
