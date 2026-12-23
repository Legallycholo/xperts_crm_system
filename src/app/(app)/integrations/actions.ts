"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { NOT_ALLOWED_OWNER, NOT_ALLOWED_WRITE, canWrite, requireSession } from "@/lib/auth/guard";
import { hasServiceKey, storesKeys } from "@/lib/env";
import { accountChoices } from "@/lib/google/sync";
import { encryptSecret } from "@/lib/google/crypto";
import { MetaError, readableAccounts, type MetaAccount } from "@/lib/meta/client";
import { StripeError, keyMode } from "@/lib/stripe/client";
import { listTransactions, packSecret, readSecret } from "@/lib/stripe/sync";
import { syncIntegration } from "@/lib/sync";
import { hashIntakeKey, newIntakeKey } from "@/lib/leads/intake";
import { siteOrigin } from "@/lib/site-origin";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/validate";
import { decodeBytes } from "@/lib/import/csv";
import { isImportKind, parseImport, type ImportKind } from "@/lib/import/schemas";
import { createClient } from "@/lib/supabase/server";

const MAX_BYTES = 4 * 1024 * 1024;
const CHUNK = 500;

type Supa = Awaited<ReturnType<typeof createClient>>;
type Row = Record<string, unknown>;

async function inChunks<T>(rows: T[], write: (chunk: T[]) => PromiseLike<{ error: { message: string } | null }>): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await write(rows.slice(i, i + CHUNK));
    if (error) throw new Error(error.message);
  }
}

async function writeRows(supabase: Supa, companyId: string, kind: ImportKind, rows: Row[]): Promise<{ written: number; duplicates: number }> {
  const s = (v: unknown) => String(v ?? "");
  const n = (v: unknown) => Number(v ?? 0);

  switch (kind) {
    case "ads_campaigns": {
      const { data: existing, error } = await supabase.from("ad_campaigns").select("id, name").eq("company_id", companyId);
      if (error) throw new Error(error.message);
      const byName = new Map((existing ?? []).map((c) => [c.name.toLowerCase(), c.id]));
      const fresh = new Map<string, { name: string; type: string }>();
      for (const r of rows) if (!byName.has(s(r.campaign).toLowerCase())) fresh.set(s(r.campaign).toLowerCase(), { name: s(r.campaign), type: s(r.type) || "Other" });
      if (fresh.size > 0) {
        const { data: inserted, error: insertError } = await supabase
          .from("ad_campaigns")
          .upsert([...fresh.entries()].map(([lower, v]) => ({ company_id: companyId, external_id: `csv:${lower}`, name: v.name, campaign_type: v.type })), { onConflict: "company_id,external_id" })
          .select("id, name");
        if (insertError) throw new Error(insertError.message);
        for (const c of inserted ?? []) byName.set(c.name.toLowerCase(), c.id);
      }
      const stats = rows.map((r) => ({
        company_id: companyId,
        campaign_id: byName.get(s(r.campaign).toLowerCase())!,
        stat_date: s(r.date),
        impressions: n(r.impressions),
        clicks: n(r.clicks),
        spend: n(r.spend),
        conversions: n(r.conversions),
        conversion_value: n(r.value),
      }));
      await inChunks(stats, (chunk) => supabase.from("ad_daily_stats").upsert(chunk, { onConflict: "campaign_id,stat_date" }));
      return { written: stats.length, duplicates: 0 };
    }
    case "ads_devices":
    case "ads_locations": {
      const dimension = kind === "ads_devices" ? "device" : "location";
      const out = rows.map((r) => ({ company_id: companyId, stat_date: s(r.date), dimension, value: s(r.label).slice(0, 200), spend: n(r.spend), clicks: n(r.clicks), conversions: n(r.conversions) }));
      await inChunks(out, (chunk) => supabase.from("ad_dimension_daily").upsert(chunk, { onConflict: "company_id,stat_date,dimension,value" }));
      return { written: out.length, duplicates: 0 };
    }
    case "analytics_daily": {
      const out = rows.map((r) => ({ company_id: companyId, stat_date: s(r.date), sessions: n(r.sessions), users: n(r.users), engaged_sessions: n(r.engaged), conversions: n(r.conversions) }));
      await inChunks(out, (chunk) => supabase.from("analytics_daily").upsert(chunk, { onConflict: "company_id,stat_date" }));
      return { written: out.length, duplicates: 0 };
    }
    case "analytics_sources": {
      const out = rows.map((r) => ({ company_id: companyId, stat_date: s(r.date), source_medium: s(r.label).slice(0, 200), sessions: n(r.sessions), conversions: n(r.conversions) }));
      await inChunks(out, (chunk) => supabase.from("analytics_source_daily").upsert(chunk, { onConflict: "company_id,stat_date,source_medium" }));
      return { written: out.length, duplicates: 0 };
    }
    case "analytics_pages": {
      const out = rows.map((r) => ({ company_id: companyId, stat_date: s(r.date), landing_page: s(r.label).slice(0, 500), sessions: n(r.sessions), conversions: n(r.conversions) }));
      await inChunks(out, (chunk) => supabase.from("analytics_page_daily").upsert(chunk, { onConflict: "company_id,stat_date,landing_page" }));
      return { written: out.length, duplicates: 0 };
    }
    case "expenses": {
      const dates = rows.map((r) => s(r.date)).sort();
      const { data: existing } = await supabase.from("expenses").select("spent_on, category, vendor, amount").eq("company_id", companyId).gte("spent_on", dates[0]).lte("spent_on", dates[dates.length - 1]).limit(10_000);
      const seen = new Set((existing ?? []).map((e) => `${e.spent_on}|${e.category.toLowerCase()}|${e.vendor.toLowerCase()}|${Number(e.amount).toFixed(2)}`));
      const fresh = rows.filter((r) => !seen.has(`${s(r.date)}|${s(r.category).toLowerCase()}|${s(r.vendor).toLowerCase()}|${n(r.amount).toFixed(2)}`));
      const out = fresh.map((r) => ({ company_id: companyId, spent_on: s(r.date), category: s(r.category).slice(0, 120), vendor: s(r.vendor).slice(0, 200), amount: n(r.amount), note: r.note ? s(r.note).slice(0, 500) : null }));
      await inChunks(out, (chunk) => supabase.from("expenses").insert(chunk));
      return { written: out.length, duplicates: rows.length - out.length };
    }
    case "contacts": {
      const emails = rows.map((r) => s(r.email)).filter(Boolean);
      const known = new Set<string>();
      for (let i = 0; i < emails.length; i += 200) {
        const { data } = await supabase.from("contact_pii").select("email").eq("company_id", companyId).in("email", emails.slice(i, i + 200));
        for (const d of data ?? []) if (d.email) known.add(d.email);
      }
      const seenInFile = new Set<string>();
      const fresh = rows.filter((r) => {
        const e = s(r.email);
        if (!e) return true;
        if (known.has(e) || seenInFile.has(e)) return false;
        seenInFile.add(e);
        return true;
      });
      const withIds = fresh.map((r) => ({ id: crypto.randomUUID(), r }));
      await inChunks(withIds, (chunk) =>
        supabase.from("contacts").insert(chunk.map(({ id, r }) => ({ id, company_id: companyId, source: s(r.source).slice(0, 200), stage: s(r.stage), lifetime_value: n(r.value) }))),
      );
      await inChunks(withIds, (chunk) =>
        supabase.from("contact_pii").insert(chunk.map(({ id, r }) => ({ contact_id: id, company_id: companyId, full_name: s(r.name).slice(0, 200), email: s(r.email) || null, phone: s(r.phone).slice(0, 40) || null }))),
      );
      return { written: withIds.length, duplicates: rows.length - withIds.length };
    }
    case "revenue": {
      const dates = rows.map((r) => s(r.date)).sort();
      const { data: existing } = await supabase.from("revenue_entries").select("earned_on, source, amount").eq("company_id", companyId).gte("earned_on", dates[0]).lte("earned_on", dates[dates.length - 1]).limit(10_000);
      const seen = new Set((existing ?? []).map((e) => `${e.earned_on}|${e.source.toLowerCase()}|${Number(e.amount).toFixed(2)}`));
      const fresh = rows.filter((r) => !seen.has(`${s(r.date)}|${s(r.source).toLowerCase()}|${n(r.amount).toFixed(2)}`));
      const out = fresh.map((r) => ({ company_id: companyId, earned_on: s(r.date), source: s(r.source).slice(0, 200), method: s(r.method) || "other", amount: n(r.amount), note: r.note ? s(r.note).slice(0, 500) : null }));
      await inChunks(out, (chunk) => supabase.from("revenue_entries").insert(chunk));
      return { written: out.length, duplicates: rows.length - out.length };
    }
  }
}

export async function importFile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;

  const kind = formData.get("kind");
  const file = formData.get("file");
  if (!isImportKind(kind)) return { error: "Choose what the file contains." };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file to upload." };
  if (file.size > MAX_BYTES) return { error: "That file is larger than 4 MB. Split it into smaller files." };

  const parsed = parseImport(kind, decodeBytes(await file.arrayBuffer()));
  if (parsed.missing.length > 0) return { error: `The file is missing these columns: ${parsed.missing.join(", ")}. Check that you chose the right file type.` };
  if (parsed.rows.length === 0) return { error: parsed.errors[0] ?? "No data rows were found in that file." };

  const supabase = await createClient();
  const { data: run } = await supabase.from("sync_runs").insert({ company_id: session.companyId, provider: "csv_import" }).select("id").single();
  try {
    const { written, duplicates } = await writeRows(supabase, session.companyId, kind, parsed.rows);
    if (run) await supabase.from("sync_runs").update({ status: "success", finished_at: new Date().toISOString(), rows_written: written }).eq("id", run.id);
    revalidatePath("/", "layout");
    const parts = [`Imported ${written} ${written === 1 ? "row" : "rows"}.`];
    if (duplicates > 0) parts.push(`${duplicates} already existed and were skipped.`);
    if (parsed.skipped > 0) parts.push(`${parsed.skipped} could not be read: ${parsed.errors.join(" ")}`);
    return { ok: true, message: parts.join(" ") };
  } catch (e) {
    const message = e instanceof Error ? e.message : "unknown error";
    if (run) await supabase.from("sync_runs").update({ status: "error", finished_at: new Date().toISOString(), error: message.slice(0, 500) }).eq("id", run.id);
    if (/row-level security|permission denied/i.test(message)) return NOT_ALLOWED_WRITE;
    return { error: "The import did not finish. Nothing was lost, and importing the same file again is safe." };
  }
}

// ---- Google connections ---------------------------------------------------------


async function ownIntegration(companyId: string, id: unknown) {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("integrations").select("id, provider").eq("id", id).eq("company_id", companyId).maybeSingle();
  return data;
}

export async function syncNow(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!canWrite(session)) return NOT_ALLOWED_WRITE;
  const integration = await ownIntegration(session.companyId, formData.get("id"));
  if (!integration) return { error: "We could not find that connection." };
  if (!hasServiceKey()) return { error: "Syncing is not set up on this server yet. An administrator needs to add the server keys." };

  const result = await syncIntegration(createAdminClient(), integration.id);
  revalidatePath("/", "layout");
  return result.ok ? { ok: true, message: `Synced ${result.rows} rows.${result.more ? " There is more history to read: press Sync now again, or it continues tomorrow." : ""}` } : { error: result.error ?? "The sync did not finish." };
}

export async function selectAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED_OWNER;
  const integration = await ownIntegration(session.companyId, formData.get("id"));
  const chosen = String(formData.get("account") ?? "");
  if (!integration || !chosen) return { error: "Choose an account." };
  if (integration.provider !== "ga4" && integration.provider !== "google_ads") return { error: "Unknown connection type." };

  try {
    const admin = createAdminClient();
    // Only accept an id Google itself lists for this sign-in, never a value typed or tampered with in the browser.
    const choices = await accountChoices(admin, integration.id, integration.provider);
    const match = choices.find((c) => c.id === chosen);
    if (!match) return { error: "That account is not available to this Google sign-in." };
    const { error } = await admin.from("integrations").update({ external_account_id: match.id, external_account_name: match.name.slice(0, 200), status: "connected", last_error: null }).eq("id", integration.id).eq("company_id", session.companyId);
    if (error) return { error: "We could not save that choice." };
  } catch {
    return { error: "We could not reach Google. Try again in a moment, or reconnect." };
  }
  revalidatePath("/integrations");
  return { ok: true };
}

export async function disconnectIntegration(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED_OWNER;
  const integration = await ownIntegration(session.companyId, formData.get("id"));
  if (!integration) return { error: "We could not find that connection." };
  const supabase = await createClient();
  // Deleting the connection also deletes its encrypted token. Data already synced stays.
  const { error } = await supabase.from("integrations").delete().eq("id", integration.id).eq("company_id", session.companyId);
  if (error) return { error: "We could not disconnect. Please try again." };
  revalidatePath("/integrations");
  return { ok: true };
}

// ---- Stripe (read only) ---------------------------------------------------------

/** Check a restricted key with a harmless read, then store it encrypted. The key is never shown again. */
export async function connectStripe(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED_OWNER;
  if (!storesKeys()) return { error: "Stripe is not set up on this server yet. An administrator needs to add the server keys." };

  const key = String(formData.get("key") ?? "").trim();
  const mode = keyMode(key);
  if (!mode) return { error: "Enter a restricted key. It starts with rk_live_ or rk_test_. A full secret key (sk_) is not accepted, because it could move money." };
  try {
    await listTransactions(key, Math.floor(Date.now() / 1000) - 30 * 86_400, null);
  } catch (e) {
    return { error: e instanceof StripeError ? e.message : "We could not reach Stripe. Please try again." };
  }

  const admin = createAdminClient();
  const { data: existing } = await admin.from("integrations").select("id, test_mode").eq("company_id", session.companyId).eq("provider", "stripe").maybeSingle();
  const testMode = mode === "test";
  const sameMode = existing?.test_mode === testMode;
  // A new key for the same mode keeps the webhook secret; switching between test and live starts clean.
  const webhookSecret = existing && sameMode ? ((await readSecret(admin, existing.id).catch(() => null))?.webhookSecret ?? null) : null;

  const { data: saved, error } = await admin
    .from("integrations")
    .upsert(
      {
        company_id: session.companyId,
        provider: "stripe",
        status: "connected",
        external_account_id: mode,
        external_account_name: testMode ? "Stripe test mode" : "Stripe",
        test_mode: testMode,
        webhook_ready: Boolean(webhookSecret),
        last_error: null,
        ...(sameMode ? {} : { backfill_done: false, sync_cursor: null, last_sync_at: null }),
      },
      { onConflict: "company_id,provider" },
    )
    .select("id")
    .single();
  if (error || !saved) return { error: "We could not save the connection. Please try again." };
  const { error: secretError } = await admin.from("integration_secrets").upsert({ integration_id: saved.id, secret_enc: packSecret({ key, webhookSecret }), updated_at: new Date().toISOString() });
  if (secretError) {
    if (!existing) await admin.from("integrations").delete().eq("id", saved.id);
    return { error: "We could not save the key. Please try again." };
  }
  // Practice payments have no use once the real account is connected.
  if (!testMode) await admin.from("payments").delete().eq("company_id", session.companyId).eq("livemode", false);
  revalidatePath("/integrations");
  return { ok: true, message: "Stripe is connected. Press Sync now to read your payments." };
}

export async function saveStripeWebhook(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED_OWNER;
  const integration = await ownIntegration(session.companyId, formData.get("id"));
  if (!integration || integration.provider !== "stripe" || !storesKeys()) return { error: "We could not find that connection." };
  const webhookSecret = String(formData.get("secret") ?? "").trim();
  if (!/^whsec_[A-Za-z0-9+/=_-]{16,200}$/.test(webhookSecret)) return { error: "Enter the signing secret. It starts with whsec_." };

  const admin = createAdminClient();
  try {
    const { key } = await readSecret(admin, integration.id);
    const { error } = await admin.from("integration_secrets").update({ secret_enc: packSecret({ key, webhookSecret }), updated_at: new Date().toISOString() }).eq("integration_id", integration.id);
    if (error) throw new Error(error.message);
    await admin.from("integrations").update({ webhook_ready: true }).eq("id", integration.id);
  } catch {
    return { error: "We could not save the signing secret. Please try again." };
  }
  revalidatePath("/integrations");
  return { ok: true, message: "Live updates are on." };
}

// ---- Facebook (read only) -------------------------------------------------------

/** Check a read-only token, pick the ad account, then store the token encrypted. It is never shown again. */
export async function connectMeta(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED_OWNER;
  if (!storesKeys()) return { error: "Facebook is not set up on this server yet. An administrator needs to add the server keys." };

  const token = String(formData.get("token") ?? "").trim();
  const wanted = String(formData.get("account") ?? "").replace(/\D/g, "");
  if (!/^[A-Za-z0-9]{40,600}$/.test(token)) return { error: "Paste the whole token. It starts with EAA." };
  let accounts: MetaAccount[];
  try {
    accounts = await readableAccounts(token);
  } catch (e) {
    return { error: e instanceof MetaError ? e.message : "We could not reach Facebook. Please try again." };
  }
  if (accounts.length === 0) return { error: "This token cannot see any ad account. In Business settings, give the system user access to your ad account." };
  const account = wanted ? accounts.find((a) => a.account_id === wanted) : accounts.length === 1 ? accounts[0] : undefined;
  if (!account) {
    const list = accounts.slice(0, 8).map((a) => `${a.name ?? "Ad account"} (${a.account_id})`).join(", ");
    return { error: wanted ? `This token cannot see that ad account. It can see: ${list}.` : `This token can see more than one ad account. Enter the ID of the one to use: ${list}.` };
  }
  if (account.currency && account.currency !== "USD") return { error: `That ad account uses ${account.currency}. The app only adds up US dollars.` };

  const admin = createAdminClient();
  const { data: existing } = await admin.from("integrations").select("id, external_account_id").eq("company_id", session.companyId).eq("provider", "meta_ads").maybeSingle();
  const { data: old } = await admin.from("meta_ads").select("id").eq("company_id", session.companyId).limit(1);
  const same = existing?.external_account_id === account.account_id;
  const { data: saved, error } = await admin
    .from("integrations")
    .upsert(
      { company_id: session.companyId, provider: "meta_ads", status: "connected", external_account_id: account.account_id, external_account_name: (account.name ?? "Facebook ad account").slice(0, 200), last_error: null, ...(same ? {} : { backfill_done: false, sync_cursor: null, last_sync_at: null }) },
      { onConflict: "company_id,provider" },
    )
    .select("id")
    .single();
  if (error || !saved) return { error: "We could not save the connection. Please try again." };
  const { error: secretError } = await admin.from("integration_secrets").upsert({ integration_id: saved.id, secret_enc: encryptSecret(token), updated_at: new Date().toISOString() });
  if (secretError) {
    if (!existing) await admin.from("integrations").delete().eq("id", saved.id);
    return { error: "We could not save the token. Please try again." };
  }
  // Two ad accounts must never be added together, so numbers from another account are cleared and read again.
  if (!same && old?.length) {
    await admin.from("meta_ads").delete().eq("company_id", session.companyId);
    await admin.from("meta_dimension_daily").delete().eq("company_id", session.companyId);
    await admin.from("meta_reach").delete().eq("company_id", session.companyId);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Facebook connected. Press Sync now to read your ads." };
}

// ---- Website form ---------------------------------------------------------------

export type IntakeState = ActionState & { url?: string; key?: string };

/** Make a new secret key for the website form. It is shown once; only its hash is stored. An older key stops working. */
export async function createIntakeKey(): Promise<IntakeState> {
  const session = await requireSession();
  if (session.role !== "owner") return NOT_ALLOWED_OWNER;
  if (!hasServiceKey()) return { error: "This is not set up on this server yet. An administrator needs to add SUPABASE_SECRET_KEY." };
  const key = newIntakeKey();
  const { error } = await createAdminClient().from("lead_intake").upsert({ company_id: session.companyId, key_hash: hashIntakeKey(key), created_at: new Date().toISOString(), last_lead_at: null });
  if (error) return { error: "We could not create the key. Please try again." };
  revalidatePath("/integrations");
  return { ok: true, url: `${await siteOrigin()}/api/leads/intake`, key };
}
