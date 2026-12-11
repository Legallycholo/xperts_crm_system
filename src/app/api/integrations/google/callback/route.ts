import { NextResponse, type NextRequest } from "next/server";
import { getSessionState } from "@/lib/auth/session";
import { googleReady } from "@/lib/env";
import { encryptSecret, verifyState } from "@/lib/google/crypto";
import { exchangeCode } from "@/lib/google/oauth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const back = (query: string) => {
    const res = NextResponse.redirect(new URL(`/integrations?${query}`, origin));
    res.cookies.delete({ name: "g_oauth_nonce", path: "/api/integrations/google" });
    return res;
  };

  const params = request.nextUrl.searchParams;
  if (params.get("error")) return back("error=denied");
  const code = params.get("code");
  const stateValue = params.get("state");
  if (!code || !stateValue) return back("error=callback");

  const state = verifyState(stateValue);
  const nonce = request.cookies.get("g_oauth_nonce")?.value;
  if (!state || !nonce || nonce !== state.n || !googleReady(state.p)) return back("error=callback");

  // The person completing the flow must still be the owner who started it.
  const session = await getSessionState();
  if (session.status !== "ready" || session.session.userId !== state.u || session.session.companyId !== state.c || session.session.role !== "owner") return back("error=owner");

  try {
    const tokens = await exchangeCode(code, origin);
    if (!tokens.refresh_token) return back("error=no_refresh");
    const admin = createAdminClient();
    const { data: integration, error } = await admin
      .from("integrations")
      .upsert({ company_id: state.c, provider: state.p, status: "connected", external_account_id: null, external_account_name: null, last_error: null }, { onConflict: "company_id,provider" })
      .select("id")
      .single();
    if (error || !integration) return back("error=save");
    const { error: secretError } = await admin
      .from("integration_secrets")
      .upsert({ integration_id: integration.id, secret_enc: encryptSecret(tokens.refresh_token), updated_at: new Date().toISOString() }, { onConflict: "integration_id" });
    if (secretError) return back("error=save");
    return back(`connected=${state.p}`);
  } catch {
    return back("error=callback");
  }
}
