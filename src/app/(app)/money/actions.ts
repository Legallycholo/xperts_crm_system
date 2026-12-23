"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { NOT_ALLOWED_WRITE, canWrite, requireSession } from "@/lib/auth/guard";
import { normalizeCategory, parseMethod } from "@/lib/finance/categories";
import { createClient } from "@/lib/supabase/server";
import { cleanText, isMonthStart, isUuid, parseAmount, parseIsoDate } from "@/lib/validate";

const FAILED: ActionState = { error: "We could not save that. Please try again." };

/** Money shows on both the Money page and Home. */
function refresh() {
  revalidatePath("/money");
  revalidatePath("/");
}

function mapError(code: string | undefined): ActionState {
  return code === "42501" ? NOT_ALLOWED_WRITE : FAILED;
}

export async function saveBudget(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;

  const amount = parseAmount(formData.get("amount"));
  const period = formData.get("period");
  const campaignRaw = formData.get("campaign_id");
  const campaignId = typeof campaignRaw === "string" && campaignRaw !== "" ? campaignRaw : null;
  const label = normalizeCategory(cleanText(formData.get("label"), 200));
  if (amount === null) return { error: "Enter a budget amount of zero or more." };
  if (!isMonthStart(period)) return { error: "That month is not valid." };
  if (campaignId && !isUuid(campaignId)) return { error: "Choose a valid campaign." };
  if (!campaignId && !label) return { error: "Name the budget, for example the cost category." };

  const supabase = await createClient();
  let finalLabel = label;
  if (campaignId) {
    const { data: campaign } = await supabase.from("ad_campaigns").select("name").eq("id", campaignId).eq("company_id", session.companyId).maybeSingle();
    if (!campaign) return { error: "We could not find that campaign." };
    finalLabel = campaign.name;
  }

  const existing = supabase.from("budgets").select("id").eq("company_id", session.companyId).eq("period_month", period);
  const { data: found } = await (campaignId ? existing.eq("campaign_id", campaignId) : existing.is("campaign_id", null).eq("label", finalLabel)).maybeSingle();

  const result = found
    ? await supabase.from("budgets").update({ amount, label: finalLabel, updated_at: new Date().toISOString() }).eq("id", found.id).eq("company_id", session.companyId)
    : await supabase.from("budgets").insert({ company_id: session.companyId, campaign_id: campaignId, label: finalLabel, period_month: period, amount });
  if (result.error) return mapError(result.error.code);
  refresh();
  return { ok: true };
}

export async function deleteBudget(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.from("budgets").delete().eq("id", id).eq("company_id", session.companyId);
  if (error) return mapError(error.code);
  refresh();
  return { ok: true };
}

export async function addExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const amount = parseAmount(formData.get("amount"));
  const date = parseIsoDate(formData.get("date"));
  const category = normalizeCategory(cleanText(formData.get("category"), 120));
  if (amount === null) return { error: "Enter an amount of zero or more." };
  if (!date) return { error: "Choose a valid date." };
  if (!category) return { error: "Enter a category, for example Labor." };

  const supabase = await createClient();
  const { error } = await supabase.from("expenses").insert({
    company_id: session.companyId,
    spent_on: date,
    category,
    vendor: cleanText(formData.get("vendor"), 200),
    amount,
    note: cleanText(formData.get("note"), 500) || null,
    created_by: session.userId,
  });
  if (error) return mapError(error.code);
  refresh();
  return { ok: true };
}

export async function deleteExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.from("expenses").delete().eq("id", id).eq("company_id", session.companyId);
  if (error) return mapError(error.code);
  refresh();
  return { ok: true };
}

export async function addRevenue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const amount = parseAmount(formData.get("amount"));
  const date = parseIsoDate(formData.get("date"));
  if (amount === null) return { error: "Enter an amount of zero or more." };
  if (!date) return { error: "Choose a valid date." };

  const supabase = await createClient();
  const { error } = await supabase.from("revenue_entries").insert({
    company_id: session.companyId,
    earned_on: date,
    source: cleanText(formData.get("source"), 200),
    method: parseMethod(formData.get("method")),
    amount,
    note: cleanText(formData.get("note"), 500) || null,
    created_by: session.userId,
  });
  if (error) return mapError(error.code);
  refresh();
  return { ok: true };
}

export async function deleteRevenue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.from("revenue_entries").delete().eq("id", id).eq("company_id", session.companyId);
  if (error) return mapError(error.code);
  refresh();
  return { ok: true };
}

/** Say whose Stripe payment this was. Refunds of the same charge follow it. An empty choice removes the link. */
export async function linkPayment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  const contact = formData.get("contact") || null;
  if (!isUuid(id) || (contact !== null && !isUuid(contact))) return { error: "Choose a customer." };
  const supabase = await createClient();
  const link = { contact_id: contact, contact_link: "manual" };
  const { data, error } = await supabase.from("payments").update(link).eq("id", id).eq("company_id", session.companyId).select("charge_id");
  if (error || !data?.length) return { error: "We could not save that. Please try again." };
  if (data[0].charge_id) await supabase.from("payments").update(link).eq("company_id", session.companyId).eq("charge_id", data[0].charge_id);
  refresh();
  return { ok: true, message: contact ? "Payment linked" : "Link removed" };
}

/** "This is different money": stop warning about this entry. */
export async function keepEntry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return { error: "We could not find that entry." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("revenue_entries").update({ duplicate_checked: true }).eq("id", id).eq("company_id", session.companyId).select("id");
  if (error || !data?.length) return { error: "We could not save that. Please try again." };
  refresh();
  return { ok: true, message: "Kept as separate money" };
}
