"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { NOT_ALLOWED_WRITE, canWrite, requireSession } from "@/lib/auth/guard";
import { parseRules, type Rule } from "@/lib/crm/segments";
import { DEAL_STAGES, EVENT_TYPES, STAGES } from "@/lib/crm/types";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { cleanText, isUuid, parseAmount } from "@/lib/validate";

const FAILED: ActionState = { error: "We could not save that. Please try again." };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const map = (code: string | undefined): ActionState => (code === "42501" ? NOT_ALLOWED_WRITE : FAILED);
const stageOk = (v: unknown): v is string => STAGES.some((s) => s.value === v);

function done(...paths: string[]): ActionState {
  for (const p of paths) revalidatePath(p);
  revalidatePath("/agents");
  return { ok: true };
}

export async function addContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const name = cleanText(formData.get("name"), 200);
  const email = cleanText(formData.get("email"), 320).toLowerCase();
  const stage = formData.get("stage");
  const value = formData.get("value") === "" ? 0 : parseAmount(formData.get("value"));
  if (!name) return { error: "Enter the person's name." };
  if (email && !EMAIL.test(email)) return { error: "That email address does not look right." };
  if (!stageOk(stage)) return { error: "Choose a stage." };
  if (value === null) return { error: "Lifetime value must be a number, or leave it blank." };

  const supabase = await createClient();
  const id = crypto.randomUUID();
  const { error } = await supabase.from("contacts").insert({ id, company_id: session.companyId, source: cleanText(formData.get("source"), 200) || "(direct) / (none)", stage, lifetime_value: value, created_by: session.userId });
  if (error) return map(error.code);
  const { error: piiError } = await supabase.from("contact_pii").insert({ contact_id: id, company_id: session.companyId, full_name: name, email: email || null, phone: cleanText(formData.get("phone"), 40) || null });
  if (piiError) {
    await supabase.from("contacts").delete().eq("id", id).eq("company_id", session.companyId); // no half-saved contact
    return piiError.code === "23505" ? { error: "A contact with that email already exists." } : map(piiError.code);
  }
  return done("/customers");
}

export async function updateContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  const stage = formData.get("stage");
  const value = parseAmount(formData.get("value"));
  if (!isUuid(id) || !stageOk(stage)) return FAILED;
  if (value === null) return { error: "Lifetime value must be a number." };
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").update({ stage, lifetime_value: value, source: cleanText(formData.get("source"), 200) || "(direct) / (none)" }).eq("id", id).eq("company_id", session.companyId);
  return error ? map(error.code) : done("/customers");
}

export async function deleteContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").delete().eq("id", id).eq("company_id", session.companyId);
  return error ? map(error.code) : done("/customers");
}

export async function logActivity(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  const type = formData.get("event_type");
  const value = formData.get("value") === "" || formData.get("value") === null ? 0 : parseAmount(formData.get("value"));
  if (!isUuid(id) || !EVENT_TYPES.some((e) => e.value === type)) return FAILED;
  if (value === null) return { error: "Value must be a number, or leave it blank." };

  const supabase = await createClient();
  const { error } = await supabase.from("contact_events").insert({ company_id: session.companyId, contact_id: id, event_type: type as string, value, note: cleanText(formData.get("note"), 500) || null });
  if (error) return map(error.code);

  if (type === "order" && value > 0) {
    // An order adds to lifetime value and makes the person a customer.
    const { data: c } = await supabase.from("contacts").select("lifetime_value").eq("id", id).eq("company_id", session.companyId).maybeSingle();
    if (c) await supabase.from("contacts").update({ lifetime_value: Number(c.lifetime_value) + value, stage: "customer" }).eq("id", id).eq("company_id", session.companyId);
  }
  return done("/customers");
}

export async function createSegment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const name = cleanText(formData.get("name"), 120);
  if (!name) return { error: "Name the segment." };

  const raw: unknown[] = [];
  for (let i = 0; i < 3; i++) {
    const field = formData.get(`field_${i}`);
    const value = formData.get(`value_${i}`);
    if (!field || field === "" || value === null || String(value).trim() === "") continue;
    raw.push({ field, op: formData.get(`op_${i}`), value });
  }
  const rules = parseRules(raw);
  if (!rules) return { error: "Add at least one condition, and check that each has a valid value." };

  const supabase = await createClient();
  const { error } = await supabase.from("segments").insert({ company_id: session.companyId, name, description: cleanText(formData.get("description"), 300), rules: rules as unknown as Json, created_by: session.userId });
  if (error) return error.code === "23505" ? { error: "A segment with that name already exists." } : map(error.code);
  return done("/customers");
}

export async function createSegmentFromSuggestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;

  const supabase = await createClient();
  const { data: rec } = await supabase.from("recommendations").select("subject, body, figures, status").eq("id", id).eq("company_id", session.companyId).eq("agent", "crm_segmenter").maybeSingle();
  if (!rec || rec.status !== "pending") return { error: "That suggestion was already handled or replaced." };
  let rules: Rule[] | null = null;
  try {
    const figures = rec.figures as { rules?: string };
    rules = parseRules(JSON.parse(figures.rules ?? "null"));
  } catch {
    rules = null;
  }
  if (!rules) return { error: "That suggestion has no usable rules. Run the analysis again." };

  const { error } = await supabase.from("segments").insert({ company_id: session.companyId, name: rec.subject.slice(0, 120), description: "Suggested by the CRM Segmenter", rules: rules as unknown as Json, ai_suggested: true, created_by: session.userId });
  if (error && error.code !== "23505") return map(error.code);
  await supabase.from("recommendations").update({ status: "approved", decided_by: session.userId, decided_at: new Date().toISOString() }).eq("id", id).eq("company_id", session.companyId);
  return done("/customers");
}

export async function deleteSegment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.from("segments").delete().eq("id", id).eq("company_id", session.companyId);
  return error ? map(error.code) : done("/customers", "/flows");
}

export async function addDeal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const title = cleanText(formData.get("title"), 200);
  const amount = formData.get("amount") === "" ? 0 : parseAmount(formData.get("amount"));
  const contact = formData.get("contact_id");
  if (!title) return { error: "Give the deal a title." };
  if (amount === null) return { error: "Amount must be a number." };
  const supabase = await createClient();
  const { error } = await supabase.from("deals").insert({ company_id: session.companyId, title, amount, contact_id: isUuid(contact) ? contact : null, owner_id: session.userId });
  return error ? map(error.code) : done("/customers");
}

export async function updateDealStage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  const stage = formData.get("stage");
  if (!isUuid(id) || !DEAL_STAGES.some((s) => s.value === stage)) return FAILED;
  const closed = stage === "won" || stage === "lost";
  const supabase = await createClient();
  const { error } = await supabase.from("deals").update({ stage: stage as string, closed_at: closed ? new Date().toISOString() : null }).eq("id", id).eq("company_id", session.companyId);
  return error ? map(error.code) : done("/customers");
}

export async function deleteDeal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.from("deals").delete().eq("id", id).eq("company_id", session.companyId);
  return error ? map(error.code) : done("/customers");
}
