import "server-only";
import { decryptSecret, encryptSecret } from "@/lib/google/crypto";
import type { AdminClient } from "@/lib/supabase/admin";
import { StripeError, stripeGet } from "./client";
import { buildLookup, matchContact, phoneKey, toPayment, type BalanceTransaction, type ContactLookup } from "./transactions";

const DAY = 86_400;
const BACKFILL_DAYS = 365;
/** Refunds, disputes and late bank payments show up after the sale, so the daily run looks back this far. */
const RECONCILE_DAYS = 35;
const PAGE = 100;
/** Keeps one run well inside the server time limit; a longer first import continues on the next run. */
const MAX_PAGES = 25;
const MAX_CUSTOMER_LOOKUPS = 40;

export type StripeSecret = { key: string; webhookSecret: string | null };
export const packSecret = (s: StripeSecret) => encryptSecret(JSON.stringify(s));

export async function readSecret(admin: AdminClient, integrationId: string): Promise<StripeSecret> {
  const { data } = await admin.from("integration_secrets").select("secret_enc").eq("integration_id", integrationId).maybeSingle();
  if (!data) throw new StripeError("No saved Stripe key for this connection. Enter it again.", true, 401);
  return JSON.parse(decryptSecret(data.secret_enc)) as StripeSecret;
}

type Page = { data: BalanceTransaction[]; has_more: boolean };

export function listTransactions(key: string, since: number, after: string | null, fetcher?: typeof fetch): Promise<Page> {
  return stripeGet<Page>(key, "balance_transactions", { limit: String(PAGE), "created[gte]": String(since), "expand[]": "data.source", ...(after ? { starting_after: after } : {}) }, fetcher);
}

async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return out;
  }
}

async function loadLookup(admin: AdminClient, companyId: string): Promise<ContactLookup> {
  const [people, linked] = await Promise.all([
    readAll((a, b) => admin.from("contact_pii").select("contact_id, email, phone").eq("company_id", companyId).order("contact_id").range(a, b)),
    readAll((a, b) => admin.from("payments").select("contact_id, customer_id, charge_id").eq("company_id", companyId).not("contact_id", "is", null).order("id").range(a, b)),
  ]);
  return buildLookup(people, linked);
}

/** Save one page. Stripe never edits a balance transaction, so known rows are only touched to add a missing contact. */
async function savePage(admin: AdminClient, companyId: string, key: string, livemode: boolean, txns: BalanceTransaction[], lookup: ContactLookup, budget: { customers: number }, fetcher?: typeof fetch): Promise<number> {
  // Oldest first, so a refund finds the payment it belongs to.
  const items = txns.map((t) => toPayment(t, livemode)).filter((x) => x !== null).reverse();
  if (items.length === 0) return 0;
  const { data: known, error } = await admin.from("payments").select("id, stripe_id, contact_id, contact_link").eq("company_id", companyId).in("stripe_id", items.map((i) => i.row.stripe_id));
  if (error) throw new Error(error.message);
  const byId = new Map((known ?? []).map((k) => [k.stripe_id, k]));

  const fresh = [];
  for (const { row, hint } of items) {
    const existing = byId.get(row.stripe_id);
    if (existing && (existing.contact_id || existing.contact_link)) continue;
    let contact = matchContact(row, hint, lookup);
    // Invoices often carry the email on the customer, not on the payment.
    if (!contact && row.kind === "payment" && !hint.email && row.customer_id && budget.customers > 0) {
      budget.customers--;
      const c = await stripeGet<{ email?: string | null; phone?: string | null }>(key, `customers/${encodeURIComponent(row.customer_id)}`, {}, fetcher).catch(() => null);
      if (c) contact = matchContact(row, { email: c.email?.trim().toLowerCase() || null, phone: phoneKey(c.phone) }, lookup);
    }
    if (contact) {
      if (row.charge_id) lookup.byCharge.set(row.charge_id, contact);
      if (row.customer_id) lookup.byCustomer.set(row.customer_id, contact);
    }
    const link = contact ? { contact_id: contact, contact_link: "auto" } : {};
    if (!existing) fresh.push({ ...row, company_id: companyId, contact_id: null, contact_link: null, ...link });
    else if (contact) await admin.from("payments").update(link).eq("id", existing.id).is("contact_link", null);
  }
  if (fresh.length === 0) return 0;
  const { error: writeError } = await admin.from("payments").upsert(fresh, { onConflict: "company_id,stripe_id", ignoreDuplicates: true });
  if (writeError) throw new Error(writeError.message);
  return fresh.length;
}

export type StripeIntegration = { id: string; company_id: string; test_mode: boolean; last_sync_at: string | null; sync_cursor: string | null; backfill_done: boolean };

/** Pull from Stripe into public.payments. Safe to run any number of times. */
export async function syncStripe(admin: AdminClient, i: StripeIntegration, opts: { quick?: boolean; fetcher?: typeof fetch; now?: number } = {}): Promise<{ rows: number; more: boolean }> {
  const { key } = await readSecret(admin, i.id);
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const lookup = await loadLookup(admin, i.company_id);
  const budget = { customers: MAX_CUSTOMER_LOOKUPS };
  let rows = 0;

  const walk = async (since: number, start: string | null, onPage?: (cursor: string) => Promise<void>) => {
    let after = start;
    for (let n = 0; n < MAX_PAGES; n++) {
      const page = await listTransactions(key, since, after, opts.fetcher);
      rows += await savePage(admin, i.company_id, key, !i.test_mode, page.data, lookup, budget, opts.fetcher);
      if (!page.has_more || page.data.length === 0) return true;
      after = page.data[page.data.length - 1].id;
      await onPage?.(after);
    }
    return false;
  };

  // A webhook only says "something changed": read the last two days again.
  if (opts.quick) {
    await walk(now - 2 * DAY, null);
    return { rows, more: false };
  }

  const lastSync = i.last_sync_at ? Math.floor(Date.parse(i.last_sync_at) / 1000) : now;
  if (i.backfill_done || i.sync_cursor) {
    // After an outage longer than the normal window, go back to the last good sync.
    await walk(Math.min(now - RECONCILE_DAYS * DAY, lastSync - 3 * DAY), null);
  }
  if (!i.backfill_done) {
    const done = await walk(now - BACKFILL_DAYS * DAY, i.sync_cursor, async (cursor) => {
      const { error } = await admin.from("integrations").update({ sync_cursor: cursor }).eq("id", i.id);
      if (error) throw new Error(error.message);
    });
    if (!done) return { rows, more: true };
    await admin.from("integrations").update({ backfill_done: true, sync_cursor: null }).eq("id", i.id);
  }
  return { rows, more: false };
}
