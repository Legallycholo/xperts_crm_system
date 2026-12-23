"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionState, type AppSession } from "@/lib/auth/session";
import type { Role } from "@/lib/auth/roles";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { isTimeZone } from "@/lib/finance/periods";
import { siteOrigin } from "@/lib/site-origin";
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
  const { sent, link } = await emailInvitation(session, email, role);
  return {
    ok: true,
    message: sent
      ? `Invitation emailed to ${email}. They join as ${role} after they accept it.`
      : `Invitation saved, but ${emailProblem()} Ask ${email} to open ${link}, sign up or sign in with that address, and accept it.`,
  };
}

const emailProblem = () => (emailConfigured() ? "the email did not go out." : "email is not set up for this app yet, so nothing was sent.");

async function emailInvitation(session: AppSession, email: string, role: Role, expires?: string): Promise<{ sent: boolean; link: string }> {
  const link = `${await siteOrigin()}/login`;
  const until = expires ? `on ${new Date(expires).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: session.timeZone })}` : "in 14 days";
  const sent = await sendEmail(
    email,
    `You are invited to ${session.companyName} on Xperts CRM`,
    `${session.fullName ?? "A teammate"} invited you to join ${session.companyName} as ${role}.\n\nCreate an account (or sign in) with this email address, then accept the invitation:\n${link}\n\nThe invitation expires ${until}. If you were not expecting it, you can ignore this email or decline it after signing in.`,
  );
  return { sent, link };
}

/** Email a pending invitation again, for one that never arrived. */
export async function resendInvitation(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const id = String(formData.get("id") ?? "");

  const supabase = await createClient();
  const { data: invite } = await supabase.from("invitations").select("email, role, expires_at").eq("id", id).eq("company_id", session.companyId).eq("status", "pending").maybeSingle();
  if (!invite) return { error: "That invitation is no longer pending." };
  if (new Date(invite.expires_at) <= new Date()) return { error: "This invitation expired. Cancel it, then invite them again." };
  const { sent } = await emailInvitation(session, invite.email, invite.role, invite.expires_at);
  return sent ? { ok: true, message: "Email sent." } : { error: emailConfigured() ? "Not sent. Please try again." : "Not sent. Email is not set up yet." };
}

export async function revokeInvitation(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const id = String(formData.get("id") ?? "");

  const supabase = await createClient();
  const { data, error } = await supabase.from("invitations").update({ status: "revoked", responded_at: new Date().toISOString() }).eq("id", id).eq("company_id", session.companyId).eq("status", "pending").select("id");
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

/** The time zone decides which day, month and quarter a payment belongs to. */
export async function saveTimeZone(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const timezone = formData.get("timezone");
  if (!isTimeZone(timezone)) return { error: "Choose a time zone from the list." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").update({ timezone }).eq("id", session.companyId).select("id");
  if (error || !data?.length) return { error: "We could not save that. Please try again." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Time zone saved." };
}

/** Dollars per month the app may spend on Claude. 0 turns it off. */
export async function saveAiLimit(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const raw = String(formData.get("ai_limit") ?? "").trim();
  const limit = Math.round(Number(raw) * 100) / 100;
  if (!raw || !Number.isFinite(limit) || limit < 0 || limit > 1000) return { error: "Enter an amount from 0 to 1000." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("companies").update({ ai_monthly_cap: limit }).eq("id", session.companyId).select("id");
  if (error || !data?.length) return { error: "We could not save that. Please try again." };
  revalidatePath("/settings");
  revalidatePath("/agents");
  return { ok: true, message: limit === 0 ? "Claude is off. The built-in rules still work." : "AI limit saved." };
}

export async function saveNotificationPrefs(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("notification_prefs").upsert(
    { company_id: session.companyId, user_id: session.userId, alerts_in_app: formData.get("alerts_in_app") === "on", weekly_briefing_email: formData.get("weekly_briefing_email") === "on", alert_emails: formData.get("alert_emails") === "on" },
    { onConflict: "company_id,user_id" },
  );
  if (error) return { error: "We could not save your preferences. Please try again." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Preferences saved." };
}

export async function decideAccessRequest(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const id = String(formData.get("id") ?? "");
  const approve = formData.get("decision") === "approve";
  const role = parseRole(formData.get("role")) ?? "viewer";

  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_access_request", { p_request: id, p_approve: approve, p_role: role });
  if (error) {
    if (error.code === "P0001") return { error: "That person already belongs to a company, so they cannot be added." };
    return { error: "That request was already handled or no longer exists." };
  }
  // No revalidate: the row stays with this confirmation and is gone (and the team list updated) on the next visit.
  return { ok: true, message: approve ? `Approved as ${role}. They can open the app now.` : "Request rejected." };
}

export async function setJoinRequestsEnabled(_prev: TeamState, formData: FormData): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const enabled = formData.get("enabled") === "on";
  const supabase = await createClient();
  const { data, error } = await supabase.from("company_join_settings").update({ accepts_requests: enabled }).eq("company_id", session.companyId).select("company_id");
  if (error || !data?.length) return { error: "We could not save that. Please try again." };
  revalidatePath("/settings");
  return { ok: true, message: enabled ? "People with the join code can now ask to join." : "Join requests are off. The code no longer works." };
}

export async function regenerateJoinCode(): Promise<TeamState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("regenerate_join_code", { p_company: session.companyId });
  if (error) return { error: "We could not create a new code. Please try again." };
  revalidatePath("/settings");
  return { ok: true, message: "New code created. The old one no longer works." };
}
