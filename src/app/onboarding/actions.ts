"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AuthState } from "@/app/login/actions";
import { getSessionState } from "@/lib/auth/session";
import { isTimeZone } from "@/lib/finance/periods";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createCompany(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 1 || name.length > 120) return { error: "Enter your company name (up to 120 characters)." };

  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login");
  if (state.status === "ready") redirect("/");

  // The browser suggests its own time zone; the Owner can change it in Settings.
  const zone = formData.get("timezone");
  const supabase = await createClient();
  // No .select(): the creator becomes owner through a database trigger after the insert.
  const { error } = await supabase.from("companies").insert({ id: crypto.randomUUID(), name, created_by: state.userId, ...(isTimeZone(zone) ? { timezone: zone } : {}) });
  if (error) return { error: "We could not create the company. Please try again." };
  redirect("/");
}

/** Accept or decline an invitation sent to this person's confirmed email. */
export async function respondToInvitation(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const id = String(formData.get("id") ?? "");
  const decision = formData.get("decision");
  if (!UUID.test(id) || (decision !== "accept" && decision !== "decline")) return { error: "That invitation could not be answered." };

  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("respond_to_invitation", { p_invitation: id, p_accept: decision === "accept" });
  if (error) {
    if (error.code === "P0001") return { error: "You already belong to a company." };
    return { error: "That invitation is no longer available. Ask the Owner to send a new one." };
  }
  if (data === "accepted") redirect("/");
  // No revalidate here: the row stays on screen with this confirmation, and is gone on the next visit.
  return { message: "Invitation declined." };
}

/** Ask the company behind a join code to let this person in. The answer never reveals whether the code was right. */
export async function requestAccess(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const code = String(formData.get("code") ?? "").trim().slice(0, 32);
  const message = String(formData.get("message") ?? "").trim().slice(0, 500);
  if (!code) return { error: "Enter the join code you were given." };

  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login");
  if (state.status === "ready") redirect("/");

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_access", { p_code: code, p_message: message });
  if (error) {
    if (error.code === "54000") return { error: "Too many attempts. Wait an hour and try again." };
    return { error: "We could not send that request. Please try again." };
  }
  revalidatePath("/onboarding");
  return { message: "If that code is valid, the company Owner has been asked to approve you. You will see the answer here." };
}

export async function withdrawAccessRequest(): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("withdraw_access_request");
  revalidatePath("/onboarding");
}
