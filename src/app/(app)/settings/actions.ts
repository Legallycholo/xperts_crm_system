"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionState, type AppSession } from "@/lib/auth/session";
import type { Role } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

export type TeamState = { ok?: boolean; error?: string; message?: string };

const ROLES: Role[] = ["owner", "marketer", "viewer"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseRole(value: FormDataEntryValue | null): Role | null {
  return ROLES.includes(value as Role) ? (value as Role) : null;
}

async function requireSession(): Promise<AppSession> {
  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login");
  if (state.status === "no-company") redirect("/onboarding");
  return state.session;
}

// The database enforces who may do this (row-level security). These checks only give friendlier messages.
const NOT_ALLOWED: TeamState = { error: "Only an Owner can do that." };

export async function inviteMember(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = parseRole(formData.get("role"));
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  if (!role) return { error: "Choose a role." };

  const supabase = await createClient();
  const { error } = await supabase.from("invitations").insert({ company_id: session.companyId, email, role, invited_by: session.userId });
  if (error) {
    if (error.code === "23505") return { error: "That email already has a pending invitation." };
    if (error.code === "42501") return NOT_ALLOWED;
    return { error: "We could not save the invitation. Please try again." };
  }
  revalidatePath("/settings");
  return { ok: true, message: `Invitation saved. Ask ${email} to create an account with that email address and they will join as ${role}.` };
}

export async function revokeInvitation(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const id = String(formData.get("id") ?? "");

  const supabase = await createClient();
  const { data, error } = await supabase.from("invitations").delete().eq("id", id).eq("company_id", session.companyId).select("id");
  if (error || !data?.length) return { error: "We could not cancel that invitation." };
  revalidatePath("/settings");
  return { ok: true };
}

export async function changeRole(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const userId = String(formData.get("user_id") ?? "");
  const role = parseRole(formData.get("role"));
  if (!role) return { error: "Choose a role." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("memberships").update({ role }).eq("company_id", session.companyId).eq("user_id", userId).select("user_id");
  if (error?.code === "23514") return { error: "A company must keep at least one Owner. Make someone else an Owner first." };
  if (error || !data?.length) return { error: "We could not change that role." };
  revalidatePath("/settings");
  return { ok: true, message: "Role updated." };
}

export async function removeMember(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  const userId = String(formData.get("user_id") ?? "");
  const leaving = userId === session.userId;
  if (!leaving && session.role !== "owner") return NOT_ALLOWED;

  const supabase = await createClient();
  const { data, error } = await supabase.from("memberships").delete().eq("company_id", session.companyId).eq("user_id", userId).select("user_id");
  if (error?.code === "23514") return { error: "A company must keep at least one Owner. Make someone else an Owner first." };
  if (error || !data?.length) return { error: "We could not remove that person." };
  if (leaving) redirect("/onboarding");
  revalidatePath("/settings");
  return { ok: true };
}

export async function saveNotificationPrefs(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("notification_prefs").upsert(
    { company_id: session.companyId, user_id: session.userId, alerts_in_app: formData.get("alerts_in_app") === "on", weekly_briefing_email: formData.get("weekly_briefing_email") === "on" },
    { onConflict: "company_id,user_id" },
  );
  if (error) return { error: "We could not save your preferences. Please try again." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Preferences saved." };
}
