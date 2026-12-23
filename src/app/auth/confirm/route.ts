import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Where the links in our emails land. The link carries a one-time token hash that is checked
 * here on the server, so it works on any device, not only the browser that asked for the email.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  // Only the two emails the app sends. The destination is fixed per type, never taken from the link.
  if (tokenHash && (type === "email" || type === "recovery")) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${type === "recovery" ? "/auth/update-password" : "/"}`);
  }
  // Any other failure here means the link is wrong, used or too old.
  return NextResponse.redirect(`${origin}/login?error=expired`);
}
