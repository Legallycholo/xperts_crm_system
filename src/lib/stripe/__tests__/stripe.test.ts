import { createHmac, randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { StripeError, keyMode, stripeGet } from "../client";
import { packSecret, syncStripe } from "../sync";
import { buildLookup, kindOf, matchContact, phoneKey, toPayment, type BalanceTransaction } from "../transactions";
import { isMoneyEvent, verifyStripeSignature } from "../webhook";
import type { AdminClient } from "@/lib/supabase/admin";

const txn = (id: string, type: string, amount: number, extra: Partial<BalanceTransaction> = {}): BalanceTransaction => ({ id, type, amount, fee: 0, net: amount, currency: "usd", created: 1_798_000_000, source: null, ...extra });
const charge = (id: string, email: string | null, customer: string | null = null) => ({ id, object: "charge", customer, billing_details: { email, phone: null } });

describe("keys", () => {
  it("accepts restricted keys only", () => {
    expect(keyMode("rk_live_" + "a".repeat(24))).toBe("live");
    expect(keyMode("rk_test_" + "a".repeat(24))).toBe("test");
    for (const bad of ["sk_live_" + "a".repeat(24), "pk_live_" + "a".repeat(24), "rk_live_", "", "rk_live_abc def ghi jkl"]) expect(keyMode(bad)).toBeNull();
  });
  it("only sends GET, pins the version and hides keys in errors", async () => {
    const calls: RequestInit[] = [];
    const deny = (async (_u: unknown, init: RequestInit) => (calls.push(init), new Response(JSON.stringify({ error: { message: "The provided key 'rk_live_***abc' lacks 'charge_read'" } }), { status: 403 }))) as unknown as typeof fetch;
    const err = await stripeGet("rk_live_x", "balance_transactions", {}, deny).catch((e) => e as StripeError);
    expect(err).toBeInstanceOf(StripeError);
    expect((err as StripeError).reauth).toBe(true);
    expect((err as StripeError).message).not.toContain("rk_live");
    expect(calls[0].method ?? "GET").toBe("GET");
    expect((calls[0].headers as Record<string, string>)["Stripe-Version"]).toMatch(/^\d{4}-\d{2}-\d{2}\./);
  });
});

describe("webhook signature", () => {
  const secret = "whsec_test";
  const body = '{"type":"charge.succeeded"}';
  const now = 1_798_000_000;
  const sign = (t: number, b = body, s = secret) => createHmac("sha256", s).update(`${t}.${b}`).digest("hex");
  it("accepts a real signature, also among several", () => {
    expect(verifyStripeSignature(body, `t=${now},v1=${sign(now)}`, secret, now)).toBe(true);
    expect(verifyStripeSignature(body, `t=${now},v1=${"0".repeat(64)},v1=${sign(now)}`, secret, now)).toBe(true);
  });
  it("refuses forged, changed, old, future and malformed messages", () => {
    expect(verifyStripeSignature(body, `t=${now},v1=${sign(now, body, "other")}`, secret, now)).toBe(false);
    expect(verifyStripeSignature(body + " ", `t=${now},v1=${sign(now)}`, secret, now)).toBe(false);
    expect(verifyStripeSignature(body, `t=${now - 301},v1=${sign(now - 301)}`, secret, now)).toBe(false);
    expect(verifyStripeSignature(body, `t=${now + 301},v1=${sign(now + 301)}`, secret, now)).toBe(false);
    expect(verifyStripeSignature(body, `t=${now},v0=${sign(now)}`, secret, now)).toBe(false);
    for (const h of [null, "", "nonsense", `v1=${sign(now)}`, `t=${now}`, `t=${now},v1=zz`]) expect(verifyStripeSignature(body, h, secret, now)).toBe(false);
  });
  it("reacts to money events only", () => {
    expect(isMoneyEvent("charge.refunded")).toBe(true);
    expect(isMoneyEvent("payout.paid")).toBe(false);
    expect(isMoneyEvent(undefined)).toBe(false);
  });
});

describe("transactions", () => {
  it("sorts money into kinds and ignores payouts, transfers and loans", () => {
    expect(["charge", "payment", "refund", "payment_refund", "stripe_fee"].map((type) => kindOf({ type }))).toEqual(["payment", "payment", "refund", "refund", "fee"]);
    expect(kindOf({ type: "adjustment", reporting_category: "dispute" })).toBe("dispute");
    expect(kindOf({ type: "adjustment", reporting_category: "other_adjustment" })).toBe("adjustment");
    for (const type of ["payout", "payout_failure", "transfer", "topup", "reserve_hold", "advance", "something_new"]) expect(kindOf({ type })).toBeNull();
  });
  it("converts cents, keeps signs and stores no personal details", () => {
    const p = toPayment(txn("txn_1", "charge", 12_345, { fee: 388, net: 11_957, source: charge("ch_1", "Jo@Example.com ") }), true)!;
    expect(p.row).toMatchObject({ amount: 123.45, fee: 3.88, net: 119.57, charge_id: "ch_1", livemode: true, kind: "payment" });
    expect(p.hint.email).toBe("jo@example.com");
    expect(JSON.stringify(p.row)).not.toMatch(/example/i);
    expect(toPayment(txn("t", "refund", -5000, { source: { id: "re_1", object: "refund", charge: "ch_1" } }), true)!.row).toMatchObject({ amount: -50, charge_id: "ch_1" });
    expect(toPayment(txn("t", "charge", 500, { currency: "jpy" }), true)!.row.amount).toBe(500);
  });
  it("matches by email, then phone, and never guesses between two people", () => {
    const l = buildLookup([{ contact_id: "A", email: "a@x.co", phone: "+1 (555) 010-2030" }, { contact_id: "B", email: null, phone: "555 777 8888" }, { contact_id: "C", email: null, phone: "5557778888" }], [{ contact_id: "D", customer_id: "cus_9", charge_id: null }]);
    const row = toPayment(txn("t", "charge", 100), true)!.row;
    expect(matchContact(row, { email: "a@x.co", phone: null }, l)).toBe("A");
    expect(matchContact(row, { email: "z@x.co", phone: phoneKey("555-010-2030") }, l)).toBe("A");
    expect(matchContact(row, { email: null, phone: phoneKey("5557778888") }, l)).toBeNull();
    expect(matchContact({ ...row, customer_id: "cus_9" }, { email: "a@x.co", phone: null }, l)).toBe("D");
  });
});

/** Just enough of the database client to run the real sync: filters, update, upsert that skips known rows. */
function fakeDb(seed: Record<string, Record<string, unknown>[]>) {
  const db: Record<string, Record<string, unknown>[]> = { payments: [], contact_pii: [], integrations: [], integration_secrets: [], ...seed };
  const from = (table: string) => {
    const filters: ((r: Record<string, unknown>) => boolean)[] = [];
    let patch: Record<string, unknown> | null = null;
    let range: [number, number] | null = null;
    const run = () => {
      let rows = db[table].filter((r) => filters.every((f) => f(r)));
      if (patch) rows.forEach((r) => Object.assign(r, patch));
      if (range) rows = rows.slice(range[0], range[1] + 1);
      return { data: rows.map((r) => ({ ...r })), error: null };
    };
    const q = {
      select: () => q,
      order: () => q,
      eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
      is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
      not: (k: string) => (filters.push((r) => r[k] != null), q),
      in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
      range: (a: number, b: number) => ((range = [a, b]), q),
      update: (p: Record<string, unknown>) => ((patch = p), q),
      upsert: (rows: Record<string, unknown>[]) => {
        for (const r of rows) if (!db[table].some((x) => x.stripe_id === r.stripe_id && x.company_id === r.company_id)) db[table].push({ id: `row${db[table].length}`, ...r });
        return Promise.resolve({ error: null });
      },
      maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
    };
    return q;
  };
  return { db, admin: { from } as unknown as AdminClient };
}

/** A pretend Stripe account, newest first, with real cursor paging. */
function fakeStripe(all: BalanceTransaction[], pageSize = 2) {
  const calls: URL[] = [];
  const fetcher = (async (input: URL) => {
    calls.push(input);
    if (input.pathname.includes("/customers/")) return Response.json({ email: "cust@x.co" });
    const since = Number(input.searchParams.get("created[gte]"));
    const list = all.filter((t) => t.created >= since);
    const after = input.searchParams.get("starting_after");
    const start = after ? list.findIndex((t) => t.id === after) + 1 : 0;
    return Response.json({ data: list.slice(start, start + pageSize), has_more: start + pageSize < list.length });
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

describe("sync", () => {
  const now = 1_798_000_000;
  beforeAll(() => {
    process.env.INTEGRATION_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  });
  const setup = (extra = {}) => {
    const integration = { id: "i1", company_id: "c1", test_mode: false, last_sync_at: null, sync_cursor: null, backfill_done: false, ...extra };
    const f = fakeDb({ integrations: [integration], integration_secrets: [{ integration_id: "i1", secret_enc: packSecret({ key: "rk_live_x", webhookSecret: null }) }], contact_pii: [{ contact_id: "A", company_id: "c1", email: "a@x.co", phone: null }, { contact_id: "K", company_id: "c1", email: "cust@x.co", phone: null }] });
    return { ...f, integration };
  };
  const day = 86_400;
  const history = [
    txn("t5", "payout", -9000, { created: now - day }),
    txn("t4", "refund", -4000, { created: now - 2 * day, source: { id: "re", object: "refund", charge: "ch_1" } }),
    txn("t3", "charge", 7000, { created: now - 40 * day, source: charge("ch_3", null, "cus_1") }),
    txn("t2", "charge", 5000, { created: now - 100 * day, source: charge("ch_2", "stranger@x.co") }),
    txn("t1", "charge", 10_000, { fee: 320, net: 9680, created: now - 200 * day, source: charge("ch_1", "a@x.co") }),
  ];

  it("reads a year across pages, matches people, and can run twice without doubling", async () => {
    const { db, admin, integration } = setup();
    const s = fakeStripe(history);
    expect(await syncStripe(admin, integration, { fetcher: s.fetcher, now })).toEqual({ rows: 4, more: false });
    const by = Object.fromEntries(db.payments.map((p) => [p.stripe_id, p]));
    expect(by.t5).toBeUndefined();
    expect(by.t1.contact_id).toBe("A");
    expect(by.t2.contact_id).toBeNull();
    expect(by.t3.contact_id).toBe("K"); // email found on the Stripe customer
    expect(db.integrations[0]).toMatchObject({ backfill_done: true, sync_cursor: null });

    const again = await syncStripe(admin, { ...integration, backfill_done: true, last_sync_at: new Date(now * 1000).toISOString() }, { fetcher: s.fetcher, now });
    expect(again.rows).toBe(0);
    expect(db.payments).toHaveLength(4);
  });
  it("continues a long first import from where it stopped", async () => {
    const { db, admin, integration } = setup();
    const many = Array.from({ length: 30 }, (_, n) => txn(`x${n}`, "charge", 100, { created: now - (n + 40) * day }));
    const s = fakeStripe(many, 1);
    const first = await syncStripe(admin, integration, { fetcher: s.fetcher, now });
    expect(first).toEqual({ rows: 25, more: true });
    expect(db.integrations[0].sync_cursor).toBe("x24");
    const second = await syncStripe(admin, { ...integration, sync_cursor: "x24" }, { fetcher: s.fetcher, now });
    expect(second).toEqual({ rows: 5, more: false });
    expect(db.payments).toHaveLength(30);
  });
  it("keeps a link a person made or removed", async () => {
    const { db, admin, integration } = setup({ backfill_done: true });
    db.payments.push({ id: "p", company_id: "c1", stripe_id: "t9", contact_id: null, contact_link: "manual" });
    const s = fakeStripe([txn("t9", "charge", 100, { created: now - day, source: charge("ch_9", "a@x.co") })]);
    await syncStripe(admin, integration, { fetcher: s.fetcher, now });
    expect(db.payments[0].contact_id).toBeNull();
  });
  it("marks test-mode rows so they stay out of totals, and goes back further after an outage", async () => {
    const { db, admin, integration } = setup({ test_mode: true, backfill_done: true, last_sync_at: new Date((now - 90 * day) * 1000).toISOString() });
    const s = fakeStripe(history);
    await syncStripe(admin, integration, { fetcher: s.fetcher, now });
    expect(db.payments.every((p) => p.livemode === false)).toBe(true);
    expect(Number(s.calls[0].searchParams.get("created[gte]"))).toBe(now - 93 * day);
  });
  it("a webhook reads only the last two days", async () => {
    const { admin, integration } = setup();
    const s = fakeStripe(history);
    await syncStripe(admin, integration, { quick: true, fetcher: s.fetcher, now });
    expect(Number(s.calls[0].searchParams.get("created[gte]"))).toBe(now - 2 * day);
  });
});
