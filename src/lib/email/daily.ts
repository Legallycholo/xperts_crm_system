import "server-only";
import { weeklyBriefing } from "@/lib/agents/weekly-briefing";
import { buildDataset } from "@/lib/data/load";
import { periodContaining, spanSoFar, todayIn, type DateSpan } from "@/lib/finance/periods";
import { summarize, type FinanceLine } from "@/lib/finance/summary";
import type { AdminClient } from "@/lib/supabase/admin";
import { alertsEmail, briefingDue, briefingEmail, lastWeeks, mondayOf } from "./briefing";
import { emailConfigured, sendEmail } from "./send";

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

async function money(admin: AdminClient, companyId: string, span: DateSpan) {
  const { data, error } = await admin.rpc("finance_lines", { p_company: companyId, p_from: span.start, p_to: span.end });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r): FinanceLine => ({ month: r.month, kind: r.kind as FinanceLine["kind"], label: r.label, amount: Number(r.amount), entries: Number(r.entries) }));
}
async function contacts(admin: AdminClient, companyId: string, span: DateSpan) {
  const { data } = await admin.rpc("lead_quality", { p_company: companyId, p_from: span.start, p_to: span.end });
  return (data ?? []).reduce((s, r) => s + Number(r.contacts), 0);
}

async function buildBriefing(admin: AdminClient, company: { id: string; name: string }, today: string) {
  const { week, before } = lastWeeks(today);
  const month = periodContaining("month", today);
  const [now, prev, soFar, newNow, newBefore, ds, waiting] = await Promise.all([
    money(admin, company.id, week),
    money(admin, company.id, before),
    money(admin, company.id, spanSoFar(month, today)),
    contacts(admin, company.id, week),
    contacts(admin, company.id, before),
    buildDataset(admin, company.id),
    admin.from("recommendations").select("subject").eq("company_id", company.id).eq("status", "pending").neq("kind", "briefing").order("created_at", { ascending: false }).limit(5),
  ]);
  const ads = ds.isSample ? null : (weeklyBriefing(ds)[0]?.body ?? null);
  // Nothing real to report yet: send nothing, not a page of zeros.
  if (!now.length && !prev.length && !soFar.length && !newNow && !ads) return null;
  return briefingEmail({
    company: company.name,
    week,
    money: now.length || prev.length ? { now: summarize(now), before: summarize(prev) } : null,
    month: soFar.length ? { label: month.label, summary: summarize(soFar) } : null,
    newContacts: { now: newNow, before: newBefore },
    ads,
    waiting: waiting.data ?? [],
    link: appUrl(),
  });
}

/** Sends the weekly briefing and new alerts to the people who asked for them. Only runs from the scheduled job. */
export async function sendDailyEmails(admin: AdminClient, now = new Date()): Promise<{ sent: number; failed: number }> {
  const out = { sent: 0, failed: 0 };
  if (!emailConfigured()) return out;
  const { data: prefs } = await admin.from("notification_prefs").select("company_id, user_id, weekly_briefing_email, alert_emails, last_briefing_on").or("weekly_briefing_email.eq.true,alert_emails.eq.true");

  for (const companyId of new Set((prefs ?? []).map((p) => p.company_id))) {
    try {
      const mine = (prefs ?? []).filter((p) => p.company_id === companyId);
      const ids = mine.map((p) => p.user_id);
      const [{ data: company }, { data: members }, { data: people }] = await Promise.all([
        admin.from("companies").select("id, name, timezone").eq("id", companyId).maybeSingle(),
        // Someone who left the company keeps their old setting, so check that they are still in.
        admin.from("memberships").select("user_id").eq("company_id", companyId).in("user_id", ids),
        admin.from("profiles").select("id, email").in("id", ids),
      ]);
      if (!company) continue;
      const inside = new Set((members ?? []).map((m) => m.user_id));
      const emailOf = new Map((people ?? []).map((p) => [p.id, p.email]));
      const active = mine.filter((p) => inside.has(p.user_id) && emailOf.get(p.user_id));
      const today = todayIn(company.timezone, now);

      const due = active.filter((p) => p.weekly_briefing_email && briefingDue(today, p.last_briefing_on));
      const mail = due.length ? await buildBriefing(admin, company, today) : null;
      for (const p of mail ? due : []) {
        // Claim it first, so two runs at the same time cannot both send.
        const { data: claimed } = await admin.from("notification_prefs").update({ last_briefing_on: today }).eq("company_id", companyId).eq("user_id", p.user_id).or(`last_briefing_on.is.null,last_briefing_on.lt.${mondayOf(today)}`).select("user_id");
        if (!claimed?.length) continue;
        if (await sendEmail(emailOf.get(p.user_id)!, mail!.subject, mail!.text)) out.sent++;
        else {
          out.failed++;
          await admin.from("notification_prefs").update({ last_briefing_on: p.last_briefing_on }).eq("company_id", companyId).eq("user_id", p.user_id);
        }
      }

      const readers = active.filter((p) => p.alert_emails);
      if (!readers.length) continue;
      const recent = new Date(now.getTime() - 3 * 86_400_000).toISOString();
      // Marking and reading in one step, for the same reason.
      const { data: alerts } = await admin.from("alerts").update({ emailed_at: now.toISOString() }).eq("company_id", companyId).is("emailed_at", null).is("dismissed_at", null).in("severity", ["warning", "critical"]).gte("created_at", recent).select("id, title, body");
      if (!alerts?.length) continue;
      const alertMail = alertsEmail(company.name, alerts, appUrl());
      let reached = 0;
      for (const p of readers) if (await sendEmail(emailOf.get(p.user_id)!, alertMail.subject, alertMail.text)) reached++;
      out.sent += reached;
      out.failed += readers.length - reached;
      if (!reached) await admin.from("alerts").update({ emailed_at: null }).in("id", alerts.map((a) => a.id));
    } catch (e) {
      out.failed++;
      console.error("Daily emails failed for a company:", e instanceof Error ? e.message : e);
    }
  }
  return out;
}
