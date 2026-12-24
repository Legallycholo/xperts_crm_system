import { after, NextResponse, type NextRequest } from "next/server";
import { hasServiceKey } from "@/lib/env";
import { hashIntakeKey, looksLikeIntakeKey } from "@/lib/leads/intake";
import { newsletterReady } from "@/lib/newsletter/config";
import { syncSubscribers } from "@/lib/newsletter/sync";
import { hashConfirmToken, looksLikeConfirmToken } from "@/lib/newsletter/tokens";
import { createAdminClient } from "@/lib/supabase/admin";

const reply = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** The website's server posts here when someone presses "Confirm my email". `result` is confirmed, already, expired or invalid. */
export async function POST(request: NextRequest) {
  const key = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!looksLikeIntakeKey(key)) return reply(401, { error: "Missing or wrong key." });
  if (!hasServiceKey()) return reply(503, { error: "Not set up yet." });
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  if (!looksLikeConfirmToken(body?.token)) return reply(200, { result: "invalid" });

  const admin = createAdminClient();
  const keyHash = hashIntakeKey(key);
  const { data, error } = await admin.rpc("newsletter_confirm", { p_key_hash: keyHash, p_token_hash: hashConfirmToken(body.token) });
  if (error || !data) return reply(500, { error: "Could not confirm. Try again." });
  if (data === "unknown_key") return reply(401, { error: "Missing or wrong key." });
  if (data === "confirmed" && newsletterReady()) {
    // Copying to Resend can wait: if it fails, the daily job and the next send both try again.
    after(async () => {
      try {
        const { data: intake } = await admin.from("lead_intake").select("company_id").eq("key_hash", keyHash).maybeSingle();
        if (intake) await syncSubscribers(admin, intake.company_id);
      } catch (e) {
        console.error("Newsletter copy after confirming failed:", e instanceof Error ? e.message : e);
      }
    });
  }
  return reply(200, { result: data });
}
