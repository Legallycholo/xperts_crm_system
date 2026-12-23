import { NextResponse, type NextRequest } from "next/server";
import { hasServiceKey } from "@/lib/env";
import { hashIntakeKey, looksLikeIntakeKey, parseLead } from "@/lib/leads/intake";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_BODY = 50_000;
const reply = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * A website form posts here and the person appears in Customers. The company's secret key says who it is for:
 * send it as "Authorization: Bearer ..." or, for form builders without headers, as ?key= in the address.
 */
export async function POST(request: NextRequest) {
  const key = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.nextUrl.searchParams.get("key") ?? "";
  if (!looksLikeIntakeKey(key)) return reply(401, { error: "Missing or wrong key." });
  if (!hasServiceKey()) return reply(503, { error: "Not set up yet." });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return reply(413, { error: "Too large." });

  let body: unknown;
  try {
    const type = request.headers.get("content-type") ?? "";
    if (type.includes("form")) body = Object.fromEntries([...(await request.formData())].filter(([, v]) => typeof v === "string"));
    else {
      const text = await request.text();
      if (text.length > MAX_BODY) return reply(413, { error: "Too large." });
      body = JSON.parse(text);
    }
  } catch {
    return reply(400, { error: "Send JSON or form fields." });
  }
  const parsed = parseLead(body);
  if ("ignored" in parsed) return reply(200, { ok: true });
  if ("error" in parsed) return reply(422, { error: parsed.error });

  const l = parsed.lead;
  const { data, error } = await createAdminClient().rpc("intake_lead", { p_key_hash: hashIntakeKey(key), p_name: l.name, p_email: l.email, p_phone: l.phone, p_message: l.message, p_source: l.source, p_click_id: l.clickId, p_note: l.note });
  if (error) return reply(500, { error: "Could not save the lead. Try again." });
  if (data === "unknown_key") return reply(401, { error: "Missing or wrong key." });
  if (data === "rate_limited") return reply(429, { error: "Too many leads at once. Try again in a minute." });
  return reply(200, { ok: true });
}
