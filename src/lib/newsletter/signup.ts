import { cleanText } from "../validate";

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

/** What the website sends when someone fills in the newsletter form. */
export function parseSignup(body: unknown): { email: string; source: string } | { error: string } {
  const o = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const email = cleanText(o.email, 321).toLowerCase();
  if (email.length > 320 || !EMAIL.test(email)) return { error: "Please enter a valid email address." };
  return { email, source: cleanText(o.source, 200) || "website" };
}
