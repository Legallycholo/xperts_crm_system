"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { NOT_ALLOWED_WRITE, canWrite, requireSession } from "@/lib/auth/guard";
import { sendEmail } from "@/lib/email/send";
import { hasServiceKey } from "@/lib/env";
import { missingForNewsletter, newsletterFrom, newsletterReplyTo } from "@/lib/newsletter/config";
import { renderIssue, type Issue } from "@/lib/newsletter/render";
import { removeContact } from "@/lib/newsletter/resend";
import { sendIssue } from "@/lib/newsletter/send";
import { reconcile } from "@/lib/newsletter/sync";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { cleanText, isUuid } from "@/lib/validate";

const FAILED: ActionState = { error: "We could not save that. Please try again." };
const NOT_SET_UP: ActionState = { error: "Newsletter email is not set up on this server yet." };
const MAX_BODY = 50_000;

function parseIssue(input: Issue): Issue | { error: string } {
  const subject = cleanText(input?.subject, 200);
  const body = typeof input?.body === "string" ? input.body : "";
  if (!subject) return { error: "Write a subject first." };
  if (body.length > MAX_BODY) return { error: "This newsletter is too long." };
  return { subject, preview: cleanText(input.preview, 200), body };
}

/** Saves a draft. The database refuses changes to anything that is not a draft any more. */
export async function saveIssue(id: string | null, input: Issue): Promise<ActionState & { id?: string }> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const issue = parseIssue(input);
  if ("error" in issue) return issue;
  const supabase = await createClient();
  if (id === null) {
    const made = crypto.randomUUID();
    const { error } = await supabase.from("newsletter_issues").insert({ id: made, company_id: session.companyId, ...issue, created_by: session.userId });
    if (error) return FAILED;
    revalidatePath("/newsletter");
    return { ok: true, id: made };
  }
  if (!isUuid(id)) return FAILED;
  const { data, error } = await supabase.from("newsletter_issues").update({ ...issue, updated_at: new Date().toISOString() }).eq("id", id).eq("company_id", session.companyId).select("id");
  if (error) return FAILED;
  if (!data.length) return { error: "This newsletter was already sent or deleted, so it cannot be changed." };
  revalidatePath("/newsletter");
  return { ok: true, id };
}

/** Emails what is on the screen to the person pressing the button, and to nobody else. */
export async function sendTest(input: Issue): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  if (missingForNewsletter().length) return NOT_SET_UP;
  const issue = parseIssue(input);
  if ("error" in issue) return issue;
  if (!issue.body.trim()) return { error: "Write something in the newsletter first." };
  if (!session.email) return { error: "Your account has no email address to send to." };
  const mail = renderIssue(issue, process.env.NEWSLETTER_SITE_URL);
  const sent = await sendEmail(session.email, `[Test] ${mail.subject}`, mail.text, { html: mail.html, from: newsletterFrom(), replyTo: newsletterReplyTo() });
  return sent ? { ok: true, message: `Test sent to ${session.email}` } : { error: "The test email did not go out. Please try again." };
}

export async function sendNow(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  if (missingForNewsletter().length) return NOT_SET_UP;
  const result = await sendIssue(createAdminClient(), session.companyId, id);
  revalidatePath("/newsletter");
  return result.ok ? { ok: true, message: `Sent to ${result.recipients} subscriber${result.recipients === 1 ? "" : "s"}` } : { error: result.error };
}

export async function deleteIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  const supabase = await createClient();
  const { data, error } = await supabase.from("newsletter_issues").delete().eq("id", id).eq("company_id", session.companyId).select("id");
  if (error) return FAILED;
  if (!data.length) return { error: "Only drafts can be deleted." };
  revalidatePath("/newsletter");
  return { ok: true, message: "Draft deleted" };
}

export async function removeSubscriber(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const id = formData.get("id");
  if (!isUuid(id)) return FAILED;
  if (!hasServiceKey()) return NOT_SET_UP;
  const admin = createAdminClient();
  const { data: person } = await admin.from("newsletter_subscribers").select("email, confirmed_at").eq("id", id).eq("company_id", session.companyId).maybeSingle();
  if (!person) return { error: "That person is no longer on the list." };
  // Out of Resend first. If that fails we stop, or they would keep getting emails while missing from this list.
  if (person.confirmed_at && process.env.EMAIL_API_KEY && !(await removeContact(person.email))) return { error: "The email service did not remove them, so they are still on the list. Please try again." };
  const { error } = await admin.from("newsletter_subscribers").delete().eq("id", id).eq("company_id", session.companyId);
  if (error) return FAILED;
  revalidatePath("/newsletter");
  return { ok: true, message: "Subscriber removed" };
}

export async function updateResults(): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  if (missingForNewsletter().length) return NOT_SET_UP;
  const ok = await reconcile(createAdminClient(), session.companyId);
  revalidatePath("/newsletter");
  return ok ? { ok: true, message: "Up to date" } : { error: "Some results could not be read from the email service. Please try again in a minute." };
}
