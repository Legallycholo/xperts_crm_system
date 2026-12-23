import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { DateSpan } from "@/lib/finance/periods";
import type { LeadLine } from "./summary";

export async function readLeadLines(supabase: SupabaseClient<Database>, companyId: string, span: DateSpan | null): Promise<LeadLine[] | null> {
  if (!span) return null;
  const { data, error } = await supabase.rpc("lead_totals", { p_company: companyId, p_from: span.start, p_to: span.end });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...r, leads: Number(r.leads) }));
}
