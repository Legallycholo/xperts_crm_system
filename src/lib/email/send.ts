import "server-only";

/** True when an email provider is configured. Email is optional: every feature still works without it. */
export const emailConfigured = () => Boolean(process.env.EMAIL_API_KEY && process.env.EMAIL_FROM);

/** Sends one email through Resend: plain text, or text plus HTML. Returns false (never throws) if email is off or the send fails. */
export async function sendEmail(to: string, subject: string, text: string, extra: { html?: string; from?: string; replyTo?: string } = {}): Promise<boolean> {
  const key = process.env.EMAIL_API_KEY;
  const from = extra.from || process.env.EMAIL_FROM;
  if (!key || !from) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, text, html: extra.html, reply_to: extra.replyTo }),
      signal: AbortSignal.timeout(8000),
    });
    // The reason goes to the server log (never the address or the key), so a failed send can be explained.
    if (!res.ok) console.error("email not sent", res.status, ((await res.json().catch(() => null)) as { name?: string } | null)?.name ?? "unknown");
    return res.ok;
  } catch (e) {
    console.error("email not sent", e instanceof Error ? e.name : "unknown");
    return false;
  }
}
