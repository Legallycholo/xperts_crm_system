import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { CrmContact, Stage } from "./types";

const PAGE = 1000;
const MAX = 20_000;

async function all<T>(build: (a: number, b: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    if (!data?.length) break;
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

/**
 * Contacts with their last-30-day activity counts. Personal details come from contact_pii, which the database
 * only returns to Owners and Marketers, so a Viewer gets null names even if the UI were bypassed.
 */
export async function loadContacts(supabase: SupabaseClient<Database>, companyId: string, withPii = true): Promise<CrmContact[]> {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [contacts, events, pii] = await Promise.all([
    all((a, b) => supabase.from("contacts").select("id, source, stage, lifetime_value, last_activity_at, created_at").eq("company_id", companyId).order("created_at", { ascending: false }).order("id").range(a, b)),
    all((a, b) => supabase.from("contact_events").select("contact_id, event_type").eq("company_id", companyId).gte("occurred_at", since).order("occurred_at").order("id").range(a, b)),
    withPii ? all((a, b) => supabase.from("contact_pii").select("contact_id, full_name, email, phone, message").eq("company_id", companyId).order("contact_id").range(a, b)) : Promise.resolve([]),
  ]);

  const counts = new Map<string, { ad: number; order: number; open: number }>();
  for (const e of events) {
    const c = counts.get(e.contact_id) ?? { ad: 0, order: 0, open: 0 };
    if (e.event_type === "ad_click") c.ad++;
    if (e.event_type === "order") c.order++;
    if (e.event_type === "email_open") c.open++;
    counts.set(e.contact_id, c);
  }
  const personal = new Map(pii.map((p) => [p.contact_id, p]));

  return contacts.map((c) => {
    const n = counts.get(c.id);
    const p = personal.get(c.id);
    return {
      id: c.id,
      name: p?.full_name ?? null,
      email: p?.email ?? null,
      phone: p?.phone ?? null,
      message: p?.message ?? null,
      source: c.source,
      stage: c.stage as Stage,
      lifetimeValue: Number(c.lifetime_value),
      lastActivityAt: c.last_activity_at,
      createdAt: c.created_at,
      adClicks30d: n?.ad ?? 0,
      orders30d: n?.order ?? 0,
      emailOpens30d: n?.open ?? 0,
    };
  });
}
