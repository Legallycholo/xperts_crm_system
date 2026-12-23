import type { NextRequest } from "next/server";
import { getSessionState } from "@/lib/auth/session";
import { INCOME_LABELS } from "@/lib/finance/categories";
import { toCsv } from "@/lib/finance/csv";
import { financeLines } from "@/lib/finance/load";
import { addDays, parsePeriod, todayIn } from "@/lib/finance/periods";
import { summarize } from "@/lib/finance/summary";
import { createClient } from "@/lib/supabase/server";

const PAGE = 1000;
const MAX = 50_000;

async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) break;
  }
  return out;
}

/** Every payment and cost of a period as a spreadsheet. Row-level security limits it to the person's own company. */
export async function GET(request: NextRequest) {
  const state = await getSessionState();
  if (state.status !== "ready") return new Response("Sign in first.", { status: 401 });
  const { session } = state;
  const period = parsePeriod(request.nextUrl.searchParams.get("period") ?? undefined, todayIn(session.timeZone));
  const supabase = await createClient();

  const [income, stripe, costs, lines] = await Promise.all([
    readAll((a, b) => supabase.from("revenue_entries").select("earned_on, source, method, amount, note").eq("company_id", session.companyId).gte("earned_on", period.start).lte("earned_on", period.end).order("earned_on").order("id").range(a, b)),
    readAll((a, b) => supabase.from("payments").select("paid_at, kind, amount, fee, currency, livemode, stripe_id").eq("company_id", session.companyId).gte("paid_at", addDays(period.start, -1)).lt("paid_at", addDays(period.end, 2)).order("paid_at").order("id").range(a, b)),
    readAll((a, b) => supabase.from("expenses").select("spent_on, category, vendor, amount, note").eq("company_id", session.companyId).gte("spent_on", period.start).lte("spent_on", period.end).order("spent_on").order("id").range(a, b)),
    financeLines(supabase, session.companyId, period),
  ]);
  const accountMonths = new Set(lines.filter((l) => l.kind === "ad_spend").map((l) => `${l.month}|${l.label.toLowerCase()}`));
  const s = summarize(lines);

  const rows: (string | number)[][] = [["Date", "Type", "Category or method", "Name", "Amount (USD)", "Counted in profit", "Note"]];
  for (const r of income) rows.push([r.earned_on, "Money in", INCOME_LABELS[r.method] ?? r.method, r.source, Number(r.amount), "Yes", r.note ?? ""]);
  for (const r of stripe) {
    const day = todayIn(session.timeZone, new Date(r.paid_at));
    if (day < period.start || day > period.end) continue;
    const counted = !r.livemode ? "No, test mode" : r.currency !== "usd" ? `No, ${r.currency.toUpperCase()}` : "Yes";
    if (r.kind === "fee") rows.push([day, "Cost", "Stripe fees", r.stripe_id, Number(r.amount), counted, ""]);
    else rows.push([day, "Money in", "Stripe", `${r.kind} ${r.stripe_id}`, Number(r.amount), counted, ""]);
    if (Number(r.fee)) rows.push([day, "Cost", "Stripe fees", r.stripe_id, -Number(r.fee), counted, ""]);
  }
  for (const r of costs) {
    const inAccount = accountMonths.has(`${r.spent_on.slice(0, 7)}-01|${r.category.toLowerCase()}`);
    rows.push([r.spent_on, "Cost", r.category, r.vendor, -Number(r.amount), inAccount ? "No, reported by the ad account" : "Yes", r.note ?? ""]);
  }
  for (const l of lines.filter((x) => x.kind === "ad_spend")) rows.push([l.month, "Cost", l.label, "Ad account, whole month", -l.amount, "Yes", ""]);
  rows.push([], ["", "Total money in", "", "", s.income], ["", "Total costs", "", "", -s.costs], ["", "Profit", "", "", s.profit]);

  return new Response("\uFEFF" + toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="money-${period.key}.csv"`, "Cache-Control": "no-store" },
  });
}
