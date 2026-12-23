import { NextResponse, type NextRequest } from "next/server";
import { hasEncryptionKey, hasServiceKey } from "@/lib/env";
import { readSecret, syncStripe } from "@/lib/stripe/sync";
import { isMoneyEvent, verifyStripeSignature } from "@/lib/stripe/webhook";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/validate";

const MAX_BODY = 1_000_000;
const refuse = () => NextResponse.json({ error: "invalid" }, { status: 400 });

/**
 * Stripe calls this when money moves. The message itself is never trusted for amounts:
 * a valid signature only makes the app read the latest transactions from Stripe again,
 * so repeats and out-of-order messages are harmless.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return refuse();
  if (!hasServiceKey() || !hasEncryptionKey()) return NextResponse.json({ error: "not configured" }, { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return refuse();
  const body = await request.text();
  if (body.length > MAX_BODY) return refuse();

  const admin = createAdminClient();
  const { data: integration } = await admin.from("integrations").select("id, company_id, provider, test_mode, last_sync_at, sync_cursor, backfill_done").eq("id", id).eq("provider", "stripe").maybeSingle();
  if (!integration) return refuse();
  const secret = await readSecret(admin, id).catch(() => null);
  if (!secret?.webhookSecret || !verifyStripeSignature(body, request.headers.get("stripe-signature"), secret.webhookSecret)) return refuse();

  let event: { type?: unknown; livemode?: unknown };
  try {
    event = JSON.parse(body);
  } catch {
    return refuse();
  }
  if (event.livemode === integration.test_mode || !isMoneyEvent(event.type)) return NextResponse.json({ received: true });

  try {
    await syncStripe(admin, integration, { quick: true });
    return NextResponse.json({ received: true });
  } catch {
    // Stripe sends the message again later; the daily sync also catches anything missed.
    return NextResponse.json({ error: "try again" }, { status: 500 });
  }
}
