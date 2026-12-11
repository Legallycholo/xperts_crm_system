import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionState } from "@/lib/auth/session";
import { googleReady } from "@/lib/env";
import { signState } from "@/lib/google/crypto";
import { authUrl } from "@/lib/google/oauth";

/** Owner-only: begins Google sign-in for one provider. A signed, expiring state plus a cookie bind the round trip to this browser. */
export async function GET(request: NextRequest) {
  const provider = request.nextUrl.searchParams.get("provider");
  const origin = request.nextUrl.origin;
  const back = (query: string) => NextResponse.redirect(new URL(`/integrations?${query}`, origin));

  if (provider !== "ga4" && provider !== "google_ads") return back("error=provider");
  const state = await getSessionState();
  if (state.status !== "ready") return NextResponse.redirect(new URL("/login", origin));
  if (state.session.role !== "owner") return back("error=owner");
  if (!googleReady(provider)) return back("error=not_configured");

  const nonce = randomBytes(16).toString("base64url");
  const signed = signState({ c: state.session.companyId, u: state.session.userId, p: provider, n: nonce, exp: Date.now() + 10 * 60_000 });
  const response = NextResponse.redirect(authUrl(provider, signed, origin));
  response.cookies.set("g_oauth_nonce", nonce, { httpOnly: true, secure: origin.startsWith("https"), sameSite: "lax", path: "/api/integrations/google", maxAge: 600 });
  return response;
}
