"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { NOT_ALLOWED_WRITE, canWrite, requireSession } from "@/lib/auth/guard";
import { parseSteps } from "@/lib/flows/steps";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { cleanText, isUuid } from "@/lib/validate";

const FAILED: ActionState = { error: "We could not save that. Please try again." };
const map = (code: string | undefined): ActionState => (code === "42501" ? NOT_ALLOWED_WRITE : FAILED);

export async function createFlow(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const name = cleanText(formData.get("name"), 120);
  if (!name) return { error: "Name the flow." };
  const segment = formData.get("segment_id");
  let raw: unknown = null;
  try {
    raw = JSON.parse(String(formData.get("steps") ?? "null"));
  } catch {
    raw = null;
  }
  const steps = parseSteps(raw);
  if (!steps) return { error: "Add at least one step, and fill in every field (waits are 1 to 365 days)." };

  const supabase = await createClient();
  const { error } = await supabase.from("flows").insert({ company_id: session.companyId, name, segment_id: isUuid(segment) ? segment : null, steps: steps as unknown as Json, status: "draft", created_by: session.userId });
  if (error) return map(error.code);
  revalidatePath("/flows");
  return { ok: true };
}

export async function setFlowStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  const status = formData.get("status");
  if (!isUuid(id) || (status !== "draft" && status !== "live" && status !== "paused")) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.from("flows").update({ status }).eq("id", id).eq("company_id", session.companyId);
  if (error) return map(error.code);
  revalidatePath("/flows");
  return { ok: true };
}

export async function deleteFlow(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.from("flows").delete().eq("id", id).eq("company_id", session.companyId);
  if (error) return map(error.code);
  revalidatePath("/flows");
  return { ok: true };
}
