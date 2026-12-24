import "server-only";
import type { AdminClient } from "@/lib/supabase/admin";
import { missingForNewsletter } from "./config";
import { createSegment, deleteBroadcast, getBroadcast, listContacts, listRecipients, putContact } from "./resend";

const DAY = 86_400_000;
/** How long an unclear send may stay unclear before we ask Resend what happened. */
const SETTLE_AFTER = 10 * 60_000;

/** The Resend segment that holds this company's readers. Made the first time it is needed. */
export async function segmentFor(admin: AdminClient, companyId: string): Promise<string | null> {
  await admin.from("newsletter_settings").upsert({ company_id: companyId }, { onConflict: "company_id", ignoreDuplicates: true });
  const { data } = await admin.from("newsletter_settings").select("segment_id").eq("company_id", companyId).maybeSingle();
  if (!data) return null;
  if (data.segment_id) return data.segment_id;
  const made = await createSegment("Website newsletter");
  if (!made.ok) return null;
  // If two requests got here together, the first one saved wins and both use it.
  await admin.from("newsletter_settings").update({ segment_id: made.data.id }).eq("company_id", companyId).is("segment_id", null);
  const { data: saved } = await admin.from("newsletter_settings").select("segment_id").eq("company_id", companyId).maybeSingle();
  return saved?.segment_id ?? null;
}

/** Copies confirmed people who are not in Resend yet. `left` is how many still are not, or null if we could not tell. */
export async function syncSubscribers(admin: AdminClient, companyId: string): Promise<{ added: number; left: number | null }> {
  const { data: waiting, error } = await admin.from("newsletter_subscribers").select("id, email, confirmed_at").eq("company_id", companyId).eq("status", "subscribed").is("resend_contact_id", null).order("confirmed_at").limit(1000);
  if (error) return { added: 0, left: null };
  if (!waiting?.length) return { added: 0, left: 0 };
  const segment = await segmentFor(admin, companyId);
  if (!segment) return { added: 0, left: waiting.length };
  let added = 0;
  for (const w of waiting) {
    const put = await putContact(w.email, segment);
    // One failure is usually everybody's failure (limit reached, wrong key), so do not keep knocking.
    if (!put.ok) break;
    const { error: failed } = await admin.from("newsletter_subscribers").update({ resend_contact_id: put.data.id }).eq("id", w.id).eq("status", "subscribed");
    if (failed) break;
    added++;
  }
  return { added, left: waiting.length - added };
}

/** Copies unsubscribes made through the link in our emails. Resend already refuses to send to them; this keeps our list honest. */
async function pullUnsubscribes(admin: AdminClient, companyId: string): Promise<boolean> {
  const { data } = await admin.from("newsletter_settings").select("segment_id").eq("company_id", companyId).maybeSingle();
  if (!data?.segment_id) return true;
  const asOf = new Date();
  const contacts = await listContacts(data.segment_id);
  if (!contacts) return false;
  await mark(admin, companyId, contacts.filter((c) => c.unsubscribed).map((c) => c.email), "unsubscribed", asOf);
  return true;
}

async function mark(admin: AdminClient, companyId: string, emails: string[], status: "unsubscribed" | "bounced" | "complained", asOf = new Date()) {
  const list = [...new Set(emails.map((e) => e.toLowerCase()))];
  for (let i = 0; i < list.length; i += 100) {
    // Someone who confirmed again after we asked Resend must not be thrown out by old news.
    await admin.from("newsletter_subscribers").update({ status, unsubscribed_at: new Date().toISOString() }).eq("company_id", companyId).eq("status", "subscribed").not("resend_contact_id", "is", null).lt("confirmed_at", asOf.toISOString()).in("email", list.slice(i, i + 100));
  }
}

/** A send that never got a clear answer. Resend knows the truth, so ask it; never send again on a guess. */
export async function settleSends(admin: AdminClient, companyId: string, now = new Date()) {
  const { data } = await admin.from("newsletter_issues").select("id, broadcast_id, claimed_at").eq("company_id", companyId).eq("status", "sending").lt("claimed_at", new Date(now.getTime() - SETTLE_AFTER).toISOString());
  for (const issue of data ?? []) {
    const row = () => admin.from("newsletter_issues");
    if (issue.broadcast_id) {
      const b = await getBroadcast(issue.broadcast_id);
      if (!b.ok && b.status !== 404) continue;
      if (b.ok && b.data.status !== "draft") {
        await row().update({ status: "sent", sent_at: issue.claimed_at }).eq("id", issue.id).eq("status", "sending");
        continue;
      }
      // Still a draft there: remove it first, so it can never go out later next to a second try.
      if (b.ok && !(await deleteBroadcast(issue.broadcast_id))) continue;
    }
    await row().update({ status: "draft", broadcast_id: null, claimed_at: null }).eq("id", issue.id).eq("status", "sending");
  }
}

async function pullResults(admin: AdminClient, companyId: string, now: Date): Promise<boolean> {
  const { data } = await admin.from("newsletter_issues").select("id, broadcast_id").eq("company_id", companyId).eq("status", "sent").not("broadcast_id", "is", null).gte("sent_at", new Date(now.getTime() - 14 * DAY).toISOString()).order("sent_at", { ascending: false }).limit(5);
  let ok = true;
  for (const issue of data ?? []) {
    const id = issue.broadcast_id!;
    const [delivered, bounced, complained, unsubscribed] = [await listRecipients(id, "delivered"), await listRecipients(id, "bounced"), await listRecipients(id, "complained"), await listRecipients(id, "unsubscribed")];
    if (!delivered || !bounced || !complained || !unsubscribed) {
      ok = false;
      continue;
    }
    await admin.from("newsletter_issues").update({ delivered: delivered.length, bounced: bounced.length, complained: complained.length, unsubscribed: unsubscribed.length }).eq("id", issue.id);
    await mark(admin, companyId, complained.map((r) => r.email), "complained");
    await mark(admin, companyId, bounced.filter((r) => r.bounce_type === "permanent").map((r) => r.email), "bounced");
  }
  return ok;
}

/** Brings our list and results in line with Resend. False means part of it could not be read; nothing was guessed. */
export async function reconcile(admin: AdminClient, companyId: string, now = new Date()): Promise<boolean> {
  await settleSends(admin, companyId, now);
  const { left } = await syncSubscribers(admin, companyId);
  const results = await pullResults(admin, companyId, now);
  const people = await pullUnsubscribes(admin, companyId);
  return left === 0 && results && people;
}

/** For the scheduled job: every company that has a list. */
export async function reconcileAll(admin: AdminClient): Promise<{ ok: number; failed: number }> {
  const out = { ok: 0, failed: 0 };
  if (missingForNewsletter().length) return out;
  const { data } = await admin.from("newsletter_settings").select("company_id");
  for (const c of data ?? []) {
    try {
      if (await reconcile(admin, c.company_id)) out.ok++;
      else out.failed++;
    } catch (e) {
      out.failed++;
      console.error("Newsletter update failed for a company:", e instanceof Error ? e.message : e);
    }
  }
  return out;
}
