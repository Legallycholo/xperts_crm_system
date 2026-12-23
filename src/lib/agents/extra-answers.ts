import "server-only";
import type { AppSession } from "@/lib/auth/session";
import type { RangeKey } from "@/lib/data/ranges";
import { loadFacebook } from "@/lib/facebook/load";
import { RESULT_LABELS } from "@/lib/facebook/summary";
import { loadFinance } from "@/lib/finance/load";
import { parsePeriod, periodContaining, todayIn } from "@/lib/finance/periods";
import { formatCurrency, formatCurrencyCents, formatNumber } from "@/lib/metrics";
import type { createClient } from "@/lib/supabase/server";

type Supa = Awaited<ReturnType<typeof createClient>>;

/** Built-in answers about company money and Facebook. Null when the question is about something else. */
export async function extraRuleAnswer(question: string, supabase: Supa, session: AppSession, range: RangeKey): Promise<string | null> {
  const q = question.toLowerCase();
  if (/(profit|expense|income|margin|money in|did we make|did i make)/.test(q)) {
    const today = todayIn(session.timeZone);
    const period = /quarter/.test(q) ? periodContaining("quarter", today) : /year/.test(q) ? periodContaining("year", today) : parsePeriod(undefined, today);
    const f = await loadFinance(session, period);
    const top = f.current.costsBy.slice(0, 3).map((c) => `- ${c.label}: ${formatCurrency(c.amount)}`).join("\n");
    return `${period.label}${f.running ? " so far" : ""}: ${formatCurrency(f.current.income)} came in, ${formatCurrency(f.current.costs)} went out, ${f.current.hasCosts ? `${formatCurrency(f.current.profit)} profit` : "and no costs are recorded yet, so profit is not known"}.${top ? `\n\nBiggest costs:\n${top}` : ""}${f.isSample ? "\n\nThese are sample numbers." : ""}`;
  }
  if (/(facebook|instagram|video)/.test(q)) {
    const fb = await loadFacebook(supabase, session.companyId, range);
    const top = fb.ads.filter((a) => a.verdict !== "early" && a.costPerResult !== null).slice(0, 3).map((a) => `- ${a.name}: ${formatCurrencyCents(a.costPerResult!)} per ${RESULT_LABELS[a.result_type].one}`).join("\n");
    return `Facebook: ${formatCurrency(fb.current.spend)} spent, ${formatNumber(fb.current.leads)} leads.${top ? `\n\nBest ads:\n${top}` : ""}\n\nBased on ${fb.isSample ? "sample" : "your"} data, ${fb.span.start} to ${fb.span.end}.`;
  }
  return null;
}
