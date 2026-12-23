import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Meter } from "./claude";

type Supa = SupabaseClient<Database>;
export type AiBudget = { cap: number; spent: number; left: number; analysesToday: number };

/** How much of this month's AI limit is used. If it cannot be read, nothing is left: better no AI than an open tab. */
export async function aiBudget(supabase: Supa, companyId: string): Promise<AiBudget> {
  const { data } = await supabase.rpc("ai_budget", { p_company: companyId });
  const b = data?.[0];
  if (!b) return { cap: 0, spent: 0, left: 0, analysesToday: 0 };
  const cap = Number(b.cap);
  const spent = Number(b.spent);
  return { cap, spent, left: Math.max(0, cap - spent), analysesToday: Number(b.analyses_today) };
}

export function meterFor(supabase: Supa, companyId: string, agent: "ask_ai" | "strategist", left: number): Meter {
  const meter: Meter = {
    left,
    onUsage: async (u) => {
      const { error } = await supabase.from("ai_usage").insert({ company_id: companyId, agent, model: u.model.slice(0, 80), input_tokens: u.input, output_tokens: u.output, cost_usd: Math.min(20, u.cost) });
      // Without a record the limit would not hold, so stop here.
      if (error) meter.left = 0;
    },
  };
  return meter;
}
