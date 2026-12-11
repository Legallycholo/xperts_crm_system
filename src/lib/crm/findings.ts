import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Finding } from "../agents/types";
import { loadContacts } from "./load";
import { describeRules, segmentMembers, type Rule } from "./segments";
import type { CrmContact } from "./types";

type Suggestion = { name: string; rules: Rule[]; why: string };

/** Pure: which useful segments are missing, given the contacts and the names already in use. */
export function suggestSegments(contacts: CrmContact[], existingNames: string[], now: Date): Finding[] {
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));
  const customers = contacts.filter((c) => c.stage === "customer").map((c) => c.lifetimeValue).sort((a, b) => a - b);
  const p80 = customers.length >= 5 ? customers[Math.floor(customers.length * 0.8)] : 0;

  const candidates: Suggestion[] = [
    ...(p80 > 0 ? [{ name: "High-value customers", rules: [{ field: "stage", op: "eq", value: "customer" }, { field: "lifetime_value", op: "gte", value: Math.round(p80) }] as Rule[], why: "Your top 20% of customers by lifetime value. Worth thanking, retaining and finding lookalikes for." }] : []),
    { name: "At risk: quiet for 45+ days", rules: [{ field: "stage", op: "eq", value: "customer" }, { field: "days_since_activity", op: "gt", value: 45 }], why: "Customers who have gone quiet. A win-back offer costs far less than a new ad click." },
    { name: "Clicked an ad, not a customer yet", rules: [{ field: "ad_clicks_30d", op: "gte", value: 1 }, { field: "stage", op: "neq", value: "customer" }], why: "People who clicked your ads in the last 30 days but have not bought. Good for remarketing." },
    { name: "Email engaged leads", rules: [{ field: "email_opens_30d", op: "gte", value: 3 }, { field: "stage", op: "eq", value: "lead" }], why: "Leads opening your emails repeatedly. Ready for a direct offer." },
  ];

  return candidates
    .filter((c) => !taken.has(c.name.toLowerCase()))
    .map((c) => ({ c, count: segmentMembers(contacts, c.rules, now).length }))
    .filter(({ count }) => count > 0)
    .map(({ c, count }) => ({
      kind: "segment" as const,
      subject: c.name,
      body: `${count} ${count === 1 ? "contact matches" : "contacts match"}: ${describeRules(c.rules)}. ${c.why}`,
      figures: { count, rules: JSON.stringify(c.rules) },
    }));
}

export async function buildCrmFindings(supabase: SupabaseClient<Database>, companyId: string): Promise<Finding[]> {
  const [contacts, { data: segments }] = await Promise.all([loadContacts(supabase, companyId, false), supabase.from("segments").select("name").eq("company_id", companyId)]);
  return suggestSegments(contacts, (segments ?? []).map((s) => s.name), new Date());
}
