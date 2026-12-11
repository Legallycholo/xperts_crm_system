import "server-only";

export const SCOPES = {
  ga4: "https://www.googleapis.com/auth/analytics.readonly",
  google_ads: "https://www.googleapis.com/auth/adwords",
} as const;

const TOKEN_URL = "https://oauth2.googleapis.com/token";

export function redirectUri(origin: string): string {
  return `${(process.env.NEXT_PUBLIC_APP_URL ?? origin).replace(/\/$/, "")}/api/integrations/google/callback`;
}

export function authUrl(provider: "ga4" | "google_ads", state: string, origin: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: SCOPES[provider],
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export class GoogleAuthError extends Error {
  constructor(
    message: string,
    readonly reauth: boolean,
  ) {
    super(message);
  }
}

async function tokenRequest(body: Record<string, string>): Promise<{ access_token: string; refresh_token?: string }> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...body }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
  if (!res.ok || !json.access_token) throw new GoogleAuthError(`Google sign-in failed (${json.error ?? res.status}).`, json.error === "invalid_grant");
  return { access_token: json.access_token, refresh_token: json.refresh_token };
}

export const exchangeCode = (code: string, origin: string) => tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(origin) });

export async function accessTokenFor(refreshToken: string): Promise<string> {
  return (await tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken })).access_token;
}
