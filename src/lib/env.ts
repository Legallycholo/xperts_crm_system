/** Which optional services are configured on this server. Missing ones switch features off instead of failing. */

export const hasServiceKey = () => Boolean(process.env.SUPABASE_SECRET_KEY);
export const hasEncryptionKey = () => Boolean(process.env.INTEGRATION_ENCRYPTION_KEY);
export const hasGoogleOAuth = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const hasAdsDeveloperToken = () => Boolean(process.env.GOOGLE_ADS_DEVELOPER_TOKEN);
export const hasAiKey = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** Stripe and Facebook need no app-wide key: the Owner enters a read-only one, which is stored encrypted. */
export const storesKeys = () => hasEncryptionKey() && hasServiceKey();
export const missingForKeys = () => [...(hasEncryptionKey() ? [] : ["INTEGRATION_ENCRYPTION_KEY"]), ...(hasServiceKey() ? [] : ["SUPABASE_SECRET_KEY"])];

/** Google sign-in for connectors needs OAuth credentials, the encryption key and the server-side Supabase key. */
export function googleReady(provider: "ga4" | "google_ads"): boolean {
  const base = hasGoogleOAuth() && hasEncryptionKey() && hasServiceKey();
  return provider === "ga4" ? base : base && hasAdsDeveloperToken();
}

export function missingForGoogle(provider: "ga4" | "google_ads"): string[] {
  const missing: string[] = [];
  if (!process.env.GOOGLE_CLIENT_ID) missing.push("GOOGLE_CLIENT_ID");
  if (!process.env.GOOGLE_CLIENT_SECRET) missing.push("GOOGLE_CLIENT_SECRET");
  if (!hasEncryptionKey()) missing.push("INTEGRATION_ENCRYPTION_KEY");
  if (!hasServiceKey()) missing.push("SUPABASE_SECRET_KEY");
  if (provider === "google_ads" && !hasAdsDeveloperToken()) missing.push("GOOGLE_ADS_DEVELOPER_TOKEN");
  return missing;
}
