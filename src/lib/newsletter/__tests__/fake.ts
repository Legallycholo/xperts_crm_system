import type { AdminClient } from "../../supabase/admin";

type Row = Record<string, unknown>;
/** A small in-memory stand-in for the database: enough filters and updates to test sending for real. */
export function fakeDb(tables: Record<string, Row[]>) {
  const from = (table: string) => {
    const rows = (tables[table] ??= []);
    const tests: ((r: Row) => boolean)[] = [];
    let op: "select" | "update" | "upsert" = "select";
    let values: Row = {};
    let single = false;
    let head = false;
    const run = () => {
      if (op === "upsert") {
        if (!rows.some((r) => r.company_id === values.company_id)) rows.push({ segment_id: null, ...values });
        return { data: null, error: null };
      }
      const hit = rows.filter((r) => tests.every((t) => t(r)));
      if (op === "update") hit.forEach((r) => Object.assign(r, values));
      const copy = hit.map((r) => ({ ...r }));
      return { data: head ? null : single ? (copy[0] ?? null) : copy, count: hit.length, error: null };
    };
    const q = {
      select: (_c?: string, o?: { head?: boolean }) => ((head = Boolean(o?.head)), q),
      update: (v: Row) => ((op = "update"), (values = v), q),
      upsert: (v: Row) => ((op = "upsert"), (values = v), q),
      eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
      is: (k: string, v: unknown) => (tests.push((r) => (r[k] ?? null) === v), q),
      not: (k: string) => (tests.push((r) => (r[k] ?? null) !== null), q),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q),
      lt: (k: string, v: string) => (tests.push((r) => typeof r[k] === "string" && (r[k] as string) < v), q),
      gte: (k: string, v: string) => (tests.push((r) => typeof r[k] === "string" && (r[k] as string) >= v), q),
      order: () => q,
      limit: () => q,
      maybeSingle: () => ((single = true), q),
      then: (done: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => Promise.resolve().then(run).then(done, fail),
    };
    return q;
  };
  return { admin: { from } as unknown as AdminClient, tables };
}

export type Hit = { method: string; path: string; body: Record<string, unknown> | null };
/** Resend, played back: `answer` returns [status, json], or throws for "no answer". Anything it leaves out succeeds. */
export function fakeResend(answer: (hit: Hit) => [number, unknown] | undefined = () => undefined) {
  const hits: Hit[] = [];
  const fetcher = async (url: string, init: RequestInit) => {
    const hit: Hit = { method: init.method ?? "GET", path: url.replace("https://api.resend.com", ""), body: init.body ? JSON.parse(String(init.body)) : null };
    hits.push(hit);
    const [status, json] = answer(hit) ?? [200, hit.method === "GET" ? { data: [], has_more: false, status: "sent" } : { id: hit.path.startsWith("/broadcasts") ? "b1" : hit.path === "/segments" ? "seg1" : "c1" }];
    return new Response(JSON.stringify(json), { status });
  };
  return { hits, fetcher, count: (method: string, path: RegExp) => hits.filter((h) => h.method === method && path.test(h.path)).length };
}
