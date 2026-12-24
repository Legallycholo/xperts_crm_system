import "server-only";
import { hasServiceKey } from "@/lib/env";

/** The sender, for example "Pressure Washing Xperts <news@updates.example.com>". Falls back to the app's own sender. */
export const newsletterFrom = () => process.env.NEWSLETTER_FROM || process.env.EMAIL_FROM || "";
export const newsletterReplyTo = () => process.env.NEWSLETTER_REPLY_TO || undefined;

/** The business website, where the link in the confirmation email goes. */
export function confirmLink(token: string): string | null {
  const site = process.env.NEWSLETTER_SITE_URL;
  if (!site || !URL.canParse(site)) return null;
  return new URL(`/newsletter/confirm?token=${token}`, site).toString();
}

export function missingForNewsletter(): string[] {
  return [...(process.env.EMAIL_API_KEY ? [] : ["EMAIL_API_KEY"]), ...(newsletterFrom() ? [] : ["NEWSLETTER_FROM"]), ...(process.env.NEWSLETTER_SITE_URL ? [] : ["NEWSLETTER_SITE_URL"]), ...(hasServiceKey() ? [] : ["SUPABASE_SECRET_KEY"])];
}
export const newsletterReady = () => missingForNewsletter().length === 0;

/** What the Resend plan allows. The page warns before it is reached. */
export const CONTACT_LIMIT = 1000;
