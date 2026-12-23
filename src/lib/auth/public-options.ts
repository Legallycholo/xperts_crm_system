/** Public settings for the sign-in page. Each feature stays hidden until its setting exists. */
export const googleSignInOn = process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN === "on";
export const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null;
