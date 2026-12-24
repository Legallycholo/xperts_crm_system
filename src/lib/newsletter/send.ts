import "server-only";
import type { AdminClient } from "@/lib/supabase/admin";
import { missingForNewsletter, newsletterFrom, newsletterReplyTo } from "./config";
import { renderIssue } from "./render";
import { createBroadcast, deleteBroadcast, refused, sendBroadcast } from "./resend";
import { segmentFor, syncSubscribers } from "./sync";

export type SendResult = { ok: true; recipients: number } | { ok: false; error: string };
const no = (error: string): SendResult => ({ ok: false, error });

/**
 * Sends one issue to everyone on the list, once. The draft is claimed first, so a double click or two people
 * pressing Send cannot send it twice. When Resend's answer is unclear, the issue stays "sending" and
 * settleSends finds out later what happened.
 */
export async function sendIssue(admin: AdminClient, companyId: string, issueId: string): Promise<SendResult> {
  if (missingForNewsletter().length) return no("Newsletter email is not set up on this server yet.");

  const { data: claimed, error } = await admin.from("newsletter_issues").update({ status: "sending", claimed_at: new Date().toISOString() }).eq("id", issueId).eq("company_id", companyId).eq("status", "draft").select("id, subject, preview, body").maybeSingle();
  if (error) return no("We could not start sending. Please try again.");
  if (!claimed) return no("This newsletter was already sent, or is being sent right now.");

  let broadcastId: string | null = null;
  /** Back to a draft. Only used while it is certain that nobody was emailed. */
  const release = async (why: string) => {
    if (broadcastId && !(await deleteBroadcast(broadcastId))) return no(`${why} We are checking with the email service; look again in 10 minutes.`);
    await admin.from("newsletter_issues").update({ status: "draft", broadcast_id: null, claimed_at: null }).eq("id", issueId).eq("status", "sending");
    return no(why);
  };

  if (!claimed.body.trim()) return release("Write something in the newsletter first.");
  const { left } = await syncSubscribers(admin, companyId);
  if (left !== 0) return release(left === null ? "We could not read the subscriber list. Nothing was sent." : `${left} subscriber${left === 1 ? "" : "s"} could not be added at the email service, so nothing was sent. Try again, and check the contact limit and the API key if it keeps happening.`);
  const [segment, { count }] = await Promise.all([segmentFor(admin, companyId), admin.from("newsletter_subscribers").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("status", "subscribed")]);
  if (!segment || count === null) return release("We could not read the subscriber list. Nothing was sent.");
  if (count === 0) return release("Nobody has confirmed their email yet, so there is no one to send to.");

  const mail = renderIssue(claimed);
  const made = await createBroadcast({ segmentId: segment, from: newsletterFrom(), replyTo: newsletterReplyTo(), subject: mail.subject, html: mail.html, text: mail.text, name: `Newsletter ${issueId}` });
  // A broadcast is only a draft until it is sent, so any failure here means nobody was emailed.
  if (!made.ok) return release("The email service did not accept this newsletter. Nothing was sent.");
  broadcastId = made.data.id;
  const { error: unsaved } = await admin.from("newsletter_issues").update({ broadcast_id: broadcastId, recipients: count }).eq("id", issueId);
  if (unsaved) return release("We could not save the newsletter. Nothing was sent.");

  const sent = await sendBroadcast(broadcastId);
  if (!sent.ok) {
    if (refused(sent)) return release("The email service refused to send this newsletter. Nothing was sent.");
    return no("The email service did not answer clearly, so we cannot say yet if it went out. Do not write it again: look here in 10 minutes and press Update results.");
  }
  await admin.from("newsletter_issues").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", issueId);
  return { ok: true, recipients: count };
}
