import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "./roles";

export type AppSession = {
  userId: string;
  email: string;
  fullName: string | null;
  companyId: string;
  companyName: string;
  /** The company's own time zone (IANA name): decides which day and month money belongs to. */
  timeZone: string;
  role: Role;
};

export type SessionState =
  | { status: "signed-out" }
  | { status: "no-company"; userId: string; email: string }
  | { status: "ready"; session: AppSession };

/** Who is signed in and what role they hold. Role comes from the memberships table, never from the token. */
export const getSessionState = cache(async (): Promise<SessionState> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return { status: "signed-out" };

  const userId = claims.sub;
  const email = typeof claims.email === "string" ? claims.email : "";

  const [{ data: membership }, { data: profile }] = await Promise.all([
    supabase.from("memberships").select("role, companies(id, name, timezone)").eq("user_id", userId).order("created_at", { ascending: true }).limit(1).maybeSingle(),
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
  ]);

  const company = membership?.companies;
  if (!membership || !company) return { status: "no-company", userId, email };

  return {
    status: "ready",
    session: { userId, email, fullName: profile?.full_name ?? null, companyId: company.id, companyName: company.name, timeZone: company.timezone, role: membership.role },
  };
});
