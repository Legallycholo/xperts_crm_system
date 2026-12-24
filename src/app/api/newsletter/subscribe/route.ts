import { NextResponse, type NextRequest } from "next/server";
import { sendEmail } from "@/lib/email/send";
import { hashIntakeKey, looksLikeIntakeKey } from "@/lib/leads/intake";
import { confirmLink, missingForNewsletter, newsletterFrom, newsletterReplyTo } from "@/lib/newsletter/config";
import { alreadyOnListEmail, confirmEmail } from "@/lib/newsletter/render";
import { parseSignup } from "@/lib/newsletter/signup";
import { hashConfirmToken, newConfirmToken } from "@/lib/newsletter/tokens";
import { createAdminClient } from "@/lib/supabase/admin";

const reply = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * The website's server posts a newsletter sign-up here with the same key it uses for leads. The person gets an
 * email and is only on the list after pressing the button in it. The answer is the same whether or not the
 * address was already known, so nobody can use the form to look someone up.
 */
export async function POST(request: NextRequest) {
  const key = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!looksLikeIntakeKey(key)) return reply(401, { error: "Missing or wrong key." });
  const missing = missingForNewsletter();
  const token = newConfirmToken();
  const link = confirmLink(token);
  if (missing.length || !link) {
    console.error("newsletter sign-up refused, not set up:", missing.join(", ") || "NEWSLETTER_SITE_URL is not a web address");
    return reply(503, { error: "Not set up yet." });
  }

  const text = await request.text();
  if (text.length > 5_000) return reply(413, { error: "Too large." });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: "Send JSON." });
  }
  const signup = parseSignup(body);
  if ("error" in signup) return reply(422, { error: signup.error });

  const admin = createAdminClient();
  const tokenHash = hashConfirmToken(token);
  const { data, error } = await admin.rpc("newsletter_subscribe", { p_key_hash: hashIntakeKey(key), p_email: signup.email, p_source: signup.source, p_token_hash: tokenHash });
  if (error) return reply(500, { error: "Could not save the sign-up. Try again." });
  if (data === "unknown_key") return reply(401, { error: "Missing or wrong key." });
  if (data === "rate_limited") return reply(429, { error: "Too many sign-ups at once. Try again later." });
  if (data === "wait") return reply(200, { ok: true });

  const mail = data === "already" ? alreadyOnListEmail() : confirmEmail(link);
  if (!(await sendEmail(signup.email, mail.subject, mail.text, { html: mail.html, from: newsletterFrom(), replyTo: newsletterReplyTo() }))) {
    // Let them try again right away instead of after the 10 minute pause.
    if (data === "send") await admin.from("newsletter_subscribers").update({ confirm_sent_at: null }).eq("token_hash", tokenHash);
    return reply(502, { error: "Could not send the confirmation email. Try again." });
  }
  return reply(200, { ok: true });
}
