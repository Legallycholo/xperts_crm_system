import { createHash, randomBytes } from "node:crypto";
import { cleanText } from "../validate";

/** What a website form sends us, whatever its builder calls the fields. */
export type IntakeLead = { name: string; email: string | null; phone: string | null; message: string | null; source: string; clickId: string | null; note: string | null };

export const newIntakeKey = () => `lead_${randomBytes(24).toString("base64url")}`;
export const hashIntakeKey = (key: string) => createHash("sha256").update(key).digest("hex");
export const looksLikeIntakeKey = (key: string) => /^lead_[A-Za-z0-9_-]{32}$/.test(key);

const norm = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIASES = {
  name: ["name", "fullname", "yourname", "customername"],
  first: ["firstname", "fname", "first"],
  last: ["lastname", "lname", "last", "surname"],
  email: ["email", "emailaddress", "youremail", "mail"],
  phone: ["phone", "phonenumber", "tel", "telephone", "mobile", "cell"],
  message: ["message", "comments", "comment", "details", "notes", "yourmessage"],
  service: ["service", "services", "servicewanted", "serviceneeded"],
  city: ["city", "town", "location"],
  page: ["page", "pageurl", "url", "landingpage"],
  utmSource: ["utmsource"],
  utmMedium: ["utmmedium"],
  gclid: ["gclid", "gbraid", "wbraid"],
  fbclid: ["fbclid"],
  /** Hidden from people; only bots fill it in. */
  trap: ["honeypot", "gotcha", "leaveblank"],
};

/** Reads flat fields, or one level inside "data", "fields" or "submission", as many form builders send them. */
function flatten(body: unknown): Map<string, string> {
  const out = new Map<string, string>();
  const add = (o: unknown, depth: number) => {
    if (typeof o !== "object" || o === null || Array.isArray(o)) return;
    for (const [k, v] of Object.entries(o).slice(0, 100)) {
      if (typeof v === "string" || typeof v === "number") {
        if (!out.has(norm(k))) out.set(norm(k), String(v));
      } else if (depth === 0 && ["data", "fields", "submission", "formdata"].includes(norm(k))) add(v, 1);
    }
  };
  add(body, 0);
  return out;
}

export function parseLead(body: unknown): { lead: IntakeLead } | { error: string } | { ignored: true } {
  const fields = flatten(body);
  const get = (key: keyof typeof ALIASES, max: number) => {
    for (const a of ALIASES[key]) {
      const v = cleanText(fields.get(a), max);
      if (v) return v;
    }
    return "";
  };
  if (get("trap", 10)) return { ignored: true };

  const rawEmail = get("email", 320).toLowerCase();
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : null;
  const rawPhone = get("phone", 40);
  const phone = rawPhone.replace(/\D/g, "").length >= 7 ? rawPhone : null;
  if (!email && !phone) return { error: "Send an email or a phone number." };

  const name = get("name", 200) || [get("first", 100), get("last", 99)].filter(Boolean).join(" ") || "Website visitor";
  const gclid = get("gclid", 300);
  const fbclid = get("fbclid", 300);
  const utmSource = get("utmSource", 90).toLowerCase();
  const source = utmSource ? `${utmSource} / ${get("utmMedium", 90).toLowerCase() || "(none)"}` : gclid ? "google / cpc" : fbclid ? "facebook / paid" : "website form";
  // The note is visible to Viewers, so it holds the job, never the person's own words.
  const note = [["Service", get("service", 120)], ["City", get("city", 80)], ["Page", get("page", 200).split("?")[0]]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(", ");
  return { lead: { name, email, phone, message: get("message", 2000) || null, source, clickId: gclid || fbclid || null, note: note.slice(0, 500) || null } };
}
