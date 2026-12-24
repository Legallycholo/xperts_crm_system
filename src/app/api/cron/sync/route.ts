import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { sendDailyEmails } from "@/lib/email/daily";
import { hasServiceKey } from "@/lib/env";
import { reconcileAll } from "@/lib/newsletter/sync";
import { syncIntegration } from "@/lib/sync";
import { createAdminClient } from "@/lib/supabase/admin";

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16 || !header.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Daily scheduled sync of every connected account. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!hasServiceKey()) return NextResponse.json({ error: "SUPABASE_SECRET_KEY is not set" }, { status: 503 });

  const admin = createAdminClient();
  // "error" is retried: a passing outage must not stop syncing for good. Only "needs_reauth" waits for a person.
  const { data: integrations } = await admin.from("integrations").select("id, company_id").in("status", ["connected", "error"]).not("external_account_id", "is", null);
  const results: { id: string; ok: boolean; rows: number }[] = [];
  for (const i of integrations ?? []) {
    const r = await syncIntegration(admin, i.id);
    results.push({ id: i.id, ok: r.ok, rows: r.rows });
  }
  // After the sync, so the emails carry today's numbers.
  const emails = await sendDailyEmails(admin);
  const newsletter = await reconcileAll(admin);
  return NextResponse.json({ emails, newsletter, synced: results.length, failed: results.filter((r) => !r.ok).length });
}
