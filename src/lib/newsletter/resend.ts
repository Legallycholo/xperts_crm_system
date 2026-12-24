import "server-only";

/** status 0 means no answer came back, so we do not know whether Resend did the work. */
export type Answer<T> = { ok: true; data: T } | { ok: false; status: number; name: string };
/** Refused for certain, so trying again is safe. A timeout or a server error is not certain. */
export const refused = (a: Answer<unknown>) => !a.ok && a.status >= 400 && a.status < 500;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call<T>(method: string, path: string, body?: unknown): Promise<Answer<T>> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`https://api.resend.com${path}`, {
        method,
        headers: { Authorization: `Bearer ${process.env.EMAIL_API_KEY}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      console.error("resend", method, path.split("/")[1], e instanceof Error ? e.name : "failed");
      return { ok: false, status: 0, name: "no_answer" };
    }
    // Too fast: Resend did nothing, so waiting and asking again cannot do the work twice.
    if (res.status === 429 && attempt < 3) {
      await pause(1000 * (attempt + 1));
      continue;
    }
    const json = (await res.json().catch(() => null)) as (T & { name?: string }) | null;
    if (res.ok) return { ok: true, data: (json ?? {}) as T };
    const name = json?.name ?? "unknown";
    // Never the path's id part: it can be an email address.
    console.error("resend", method, path.split("/")[1], res.status, name);
    return { ok: false, status: res.status, name };
  }
}

export const createSegment = (name: string) => call<{ id: string }>("POST", "/segments", { name });

const at = (email: string) => `/contacts/${encodeURIComponent(email)}`;

/** Puts a confirmed person in the segment. Works for new people and for those who left and came back. */
export async function putContact(email: string, segmentId: string): Promise<Answer<{ id: string }>> {
  const made = await call<{ id: string }>("POST", "/contacts", { email, unsubscribed: false, segments: [{ id: segmentId }] });
  // Not a "they already exist" kind of answer: stop here.
  if (!made.ok && (!refused(made) || [401, 403, 429].includes(made.status))) return made;
  const back = await call<{ id: string }>("PATCH", at(email), { unsubscribed: false });
  if (!back.ok) return back;
  if (!made.ok) {
    const added = await call("POST", `${at(email)}/segments/${segmentId}`);
    if (!added.ok) return added;
  }
  return { ok: true, data: { id: made.ok ? made.data.id : back.data.id } };
}

export async function removeContact(email: string): Promise<boolean> {
  const r = await call("DELETE", at(email));
  return r.ok || r.status === 404;
}

/** Every page of a list, or null when any page fails: half a list must never be taken for the whole one. */
async function all<T extends { id: string }>(path: string, maxPages = 20): Promise<T[] | null> {
  const out: T[] = [];
  let after = "";
  for (let i = 0; i < maxPages; i++) {
    const r = await call<{ data: T[]; has_more: boolean }>("GET", `${path}${path.includes("?") ? "&" : "?"}limit=100${after ? `&after=${encodeURIComponent(after)}` : ""}`);
    if (!r.ok) return null;
    out.push(...r.data.data);
    if (!r.data.has_more || !r.data.data.length) return out;
    after = r.data.data[r.data.data.length - 1].id;
  }
  return null;
}

export const listContacts = (segmentId: string) => all<{ id: string; email: string; unsubscribed: boolean }>(`/contacts?segment_id=${segmentId}`);

export type Broadcast = { segmentId: string; from: string; replyTo?: string; subject: string; html: string; text: string; name: string };
export const createBroadcast = (b: Broadcast) =>
  call<{ id: string }>("POST", "/broadcasts", { segment_id: b.segmentId, from: b.from, reply_to: b.replyTo, subject: b.subject, html: b.html, text: b.text, name: b.name });
export const sendBroadcast = (id: string) => call<{ id: string }>("POST", `/broadcasts/${id}/send`, {});
export const getBroadcast = (id: string) => call<{ status: string }>("GET", `/broadcasts/${id}`);
export const deleteBroadcast = async (id: string) => {
  const r = await call("DELETE", `/broadcasts/${id}`);
  return r.ok || r.status === 404;
};
export const listRecipients = (id: string, type: "delivered" | "bounced" | "complained" | "unsubscribed") => all<{ id: string; email: string; bounce_type?: string }>(`/broadcasts/${id}/recipients?type=${type}`);
