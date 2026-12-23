"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { NOT_ALLOWED_OWNER, requireSession } from "@/lib/auth/guard";
import { isLeadKind } from "@/lib/leads/kinds";
import { createClient } from "@/lib/supabase/server";
import { cleanText, isUuid } from "@/lib/validate";

/** The Owner says what a conversion is and whether it counts as a lead. */
export async function saveConversionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED_OWNER;
  const id = formData.get("id");
  const kind = formData.get("kind");
  const label = cleanText(formData.get("label"), 120);
  if (!isUuid(id) || !isLeadKind(kind)) return { error: "Choose what this conversion is." };
  if (!label) return { error: "Enter a name." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("conversion_actions").update({ kind, label, counts_as_lead: formData.get("counts") === "on", confirmed: true }).eq("id", id).eq("company_id", session.companyId).select("id");
  if (error || !data?.length) return { error: "We could not save that. Please try again." };
  revalidatePath("/marketing");
  return { ok: true, message: "Lead settings saved" };
}
