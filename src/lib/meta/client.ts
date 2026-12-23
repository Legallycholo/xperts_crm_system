import "server-only";

/** Pinned so a Meta release never changes what we read. Meta retires each version after a while: check its changelog yearly. */
export const graphVersion = () => process.env.META_GRAPH_VERSION || "v27.0";
const BASE = "https://graph.facebook.com";

export class MetaError extends Error {
  constructor(
    message: string,
    /** True when only a new token can fix it. */
    readonly reauth: boolean,
    /** True when Meta says the question was too big, so a shorter date range may work. */
    readonly tooMuch = false,
  ) {
    super(message);
  }
}

type GraphError = { error?: { message?: string; code?: number; error_subcode?: number } };
const LIMIT_CODES = new Set([4, 17, 32, 613, 80000, 80004]);
const redact = (t: string) => t.replace(/EA[A-Za-z0-9]{20,}/g, "the token");

/** The only way this app talks to Meta. It can send GET requests and nothing else; the token goes in a header, never in an address. */
export async function metaGet<T>(token: string, path: string, params: Record<string, string> = {}, fetcher: typeof fetch = fetch, pause = 1500): Promise<T> {
  const url = new URL(`${BASE}/${graphVersion()}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetcher(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(45_000) });
    } catch {
      if (attempt < 2) continue;
      throw new MetaError("Facebook did not answer. Try again in a moment.", false, true);
    }
    if (res.ok) return (await res.json()) as T;
    const e = ((await res.json().catch(() => null)) as GraphError | null)?.error;
    const code = e?.code ?? 0;
    const detail = redact(e?.message ?? "").slice(0, 250);
    if (code === 190 || code === 102) throw new MetaError("Facebook did not accept the token. It may have expired or been removed. Enter a new one.", true);
    if (code === 10 || code === 3 || (code >= 200 && code <= 299)) throw new MetaError(`The Facebook token is missing a permission. It needs ads_read on this ad account. ${detail}`.trim(), true);
    if (code === 1 && /reduce the amount/i.test(detail)) throw new MetaError("Facebook asked for a smaller question.", false, true);
    if ((LIMIT_CODES.has(code) || res.status >= 500 || code === 1 || code === 2) && attempt < 2) {
      await new Promise((r) => setTimeout(r, pause * 3 ** attempt));
      continue;
    }
    if (LIMIT_CODES.has(code)) throw new MetaError("Facebook is limiting how fast we can read. The next sync continues where this one stopped.", false);
    throw new MetaError(detail || `Facebook answered with an error (${res.status}).`, false);
  }
}

type Page<T> = { data?: T[]; paging?: { cursors?: { after?: string }; next?: string } };

/** Reads every page. Meta's "next" address contains the token, so only its cursor is used. */
export async function metaAll<T>(token: string, path: string, params: Record<string, string>, fetcher?: typeof fetch, pause?: number): Promise<T[]> {
  const out: T[] = [];
  let after: string | undefined;
  for (let n = 0; n < 60; n++) {
    const page: Page<T> = await metaGet<Page<T>>(token, path, { limit: "250", ...params, ...(after ? { after } : {}) }, fetcher, pause);
    out.push(...(page.data ?? []));
    after = page.paging?.next ? page.paging.cursors?.after : undefined;
    if (!after) return out;
  }
  throw new MetaError("Facebook returned too many rows for one question.", false, true);
}

export type MetaAccount = { account_id: string; name?: string; currency?: string; timezone_name?: string };

/** The ad accounts a token can read. Refuses a token that could also change ads. */
export async function readableAccounts(token: string, fetcher?: typeof fetch): Promise<MetaAccount[]> {
  const permissions = await metaGet<{ data?: { permission: string; status: string }[] }>(token, "me/permissions", {}, fetcher).catch((e: MetaError) => {
    if (e.reauth && /did not accept/.test(e.message)) throw e;
    return null;
  });
  if (permissions?.data?.some((p) => p.permission === "ads_management" && p.status === "granted")) throw new MetaError("This token can also change your ads (ads_management). Create one with only ads_read.", false);
  return metaAll<MetaAccount>(token, "me/adaccounts", { fields: "account_id,name,currency,timezone_name" }, fetcher);
}
