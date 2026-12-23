import type { AdminClient } from "@/lib/supabase/admin";
import type { LeadKind } from "./kinds";

type Guess = { kind: LeadKind; counts_as_lead: boolean };
const lead = (kind: LeadKind): Guess => ({ kind, counts_as_lead: true });
const FORM_CATEGORIES = new Set(["SUBMIT_LEAD_FORM", "REQUEST_QUOTE", "BOOK_APPOINTMENT", "CONTACT"]);

/** First guess from Google's own type and category. The Owner confirms or changes it on the Leads tab. */
export function guessAdsAction(a: { name: string; category: string; type: string }): Guess {
  if (a.type === "AD_CALL") return lead("ad_call");
  if (a.type === "WEBSITE_CALL" || a.type === "CLICK_TO_CALL") return lead("site_call");
  if (a.type === "LEAD_FORM_SUBMIT" || FORM_CATEGORIES.has(a.category)) return /call|phone/i.test(a.name) ? lead("site_call") : lead("form");
  if (a.category === "PHONE_CALL_LEAD") return lead(/ad/i.test(a.name) && a.type !== "WEBPAGE" ? "ad_call" : "site_call");
  if (a.category === "PURCHASE") return { kind: "purchase", counts_as_lead: false };
  return { kind: "other", counts_as_lead: false };
}

export function guessGa4Event(name: string): Guess {
  if (/call|phone|(^|_)tel(_|$)/i.test(name)) return lead("site_call");
  if (/lead|form|quote|contact|book/i.test(name)) return lead("form");
  if (/purchase/i.test(name)) return { kind: "purchase", counts_as_lead: false };
  return { kind: "other", counts_as_lead: false };
}

type Action = { external_id: string; name: string } & Guess;
type Day = { action: string; campaign_id: string | null; stat_date: string; conversions: number; value: number };

/** Adds new actions with our guess, never changing what a person chose, then replaces the days that were read again. */
export async function saveConversions(admin: AdminClient, companyId: string, source: "google_ads" | "ga4", actions: Action[], days: Day[], since: string): Promise<number> {
  const check = <T,>(r: { data?: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  if (actions.length > 0) {
    check(await admin.from("conversion_actions").upsert(actions.map((a) => ({ ...a, label: a.name.slice(0, 120), company_id: companyId, source })), { onConflict: "company_id,source,external_id", ignoreDuplicates: true }));
  }
  const known = check(await admin.from("conversion_actions").select("id, external_id").eq("company_id", companyId).eq("source", source).limit(1000)) ?? [];
  if (known.length === 0) return 0;
  const ids = new Map(known.map((k) => [k.external_id, k.id]));

  // Google can take a conversion back later, so old rows are cleared instead of only overwritten.
  check(await admin.from("conversion_daily").delete().eq("company_id", companyId).in("action_id", [...ids.values()]).gte("stat_date", since));
  const merged = new Map<string, { company_id: string; action_id: string; campaign_id: string | null; stat_date: string; conversions: number; value: number }>();
  for (const d of days) {
    const action_id = ids.get(d.action);
    if (!action_id || (d.conversions === 0 && d.value === 0)) continue;
    const key = `${action_id}|${d.campaign_id}|${d.stat_date}`;
    const cur = merged.get(key);
    if (cur) {
      cur.conversions += d.conversions;
      cur.value += d.value;
    } else merged.set(key, { company_id: companyId, action_id, campaign_id: d.campaign_id, stat_date: d.stat_date, conversions: d.conversions, value: d.value });
  }
  const rows = [...merged.values()];
  for (let i = 0; i < rows.length; i += 500) check(await admin.from("conversion_daily").insert(rows.slice(i, i + 500)));
  return rows.length;
}
