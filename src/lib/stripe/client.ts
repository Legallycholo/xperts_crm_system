import "server-only";

/** Pinned so a Stripe release never changes the shape of what we read. Check the changelog before moving it. */
export const STRIPE_VERSION = "2026-12-16.endive";
const BASE = "https://api.stripe.com/v1/";

export class StripeError extends Error {
  /** True when only a new key can fix it, so the connection asks to be reconnected. */
  constructor(message: string, readonly reauth: boolean, readonly status: number) {
    super(message);
  }
}

export type StripeKeyMode = "live" | "test";

/** Only restricted keys are accepted: a full secret key could move money, and this app must never be able to. */
export function keyMode(key: string): StripeKeyMode | null {
  const m = /^rk_(live|test)_[A-Za-z0-9]{10,240}$/.exec(key);
  return m ? (m[1] as StripeKeyMode) : null;
}

const redact = (text: string) => text.replace(/\b[rsp]k_(live|test)_[A-Za-z0-9*]+/g, "the key");

/** The only way this app talks to Stripe. It can send GET requests and nothing else. */
export async function stripeGet<T>(key: string, path: string, params: Record<string, string> = {}, fetcher: typeof fetch = fetch): Promise<T> {
  const url = new URL(path, BASE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetcher(url, { headers: { Authorization: `Bearer ${key}`, "Stripe-Version": STRIPE_VERSION }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
    } catch {
      if (attempt < 2) continue;
      throw new StripeError("Stripe did not answer. Try again in a moment.", false, 0);
    }
    if (res.ok) return (await res.json()) as T;
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      continue;
    }
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    const detail = redact(body?.error?.message ?? "").slice(0, 300);
    if (res.status === 401) throw new StripeError("Stripe did not accept the key. It may have been deleted or expired. Enter a new one.", true, 401);
    if (res.status === 403) throw new StripeError(`The Stripe key is missing a read permission. ${detail}`.trim(), true, 403);
    throw new StripeError(detail || `Stripe answered with an error (${res.status}).`, false, res.status);
  }
}
