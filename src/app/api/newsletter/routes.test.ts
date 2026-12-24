import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({ rpc: vi.fn(), updates: [] as unknown[] }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: db.rpc, from: () => ({ update: (v: unknown) => ({ eq: async () => (db.updates.push(v), {}) }) }) }) }));
vi.mock("next/server", async (real) => ({ ...(await real<typeof import("next/server")>()), after: vi.fn() }));

import { POST as confirm } from "./confirm/route";
import { POST as subscribe } from "./subscribe/route";

const KEY = `lead_${"k".repeat(32)}`;
const post = (body: unknown, key: string | null = KEY) => new NextRequest("https://crm.test/api", { method: "POST", headers: key ? { authorization: `Bearer ${key}` } : {}, body: typeof body === "string" ? body : JSON.stringify(body) });
const mails: { to: string; subject: string; text: string; html: string; from: string }[] = [];
let mailOk = true;

beforeEach(() => {
  mails.length = 0;
  db.updates.length = 0;
  mailOk = true;
  db.rpc.mockReset();
  vi.stubEnv("EMAIL_API_KEY", "k");
  vi.stubEnv("NEWSLETTER_FROM", "Wash <n@x.co>");
  vi.stubEnv("NEWSLETTER_SITE_URL", "https://site.test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "s");
  vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => (mails.push(JSON.parse(String(init.body))), new Response("{}", { status: mailOk ? 200 : 500 })));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("subscribe", () => {
  it("emails a link and stores only its hash", async () => {
    db.rpc.mockResolvedValue({ data: "send", error: null });
    const res = await subscribe(post({ email: "Jo@X.co" }));
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
    const token = /https:\/\/site\.test\/newsletter\/confirm\?token=([\w-]{43})/.exec(mails[0].text)![1];
    expect(mails[0]).toMatchObject({ to: "jo@x.co", from: "Wash <n@x.co>" });
    expect(JSON.stringify(db.rpc.mock.calls)).not.toContain(token);
  });
  it("answers the same for new, waiting and known people", async () => {
    const answers = [];
    for (const data of ["send", "wait", "already"]) {
      db.rpc.mockResolvedValue({ data, error: null });
      const r = await subscribe(post({ email: "a@x.co" }));
      answers.push([r.status, await r.text()]);
    }
    expect(new Set(answers.map(String)).size).toBe(1);
    expect(mails.map((m) => m.subject)).toEqual(["Confirm your email for our newsletter", "You are already on our newsletter list"]);
  });
  it("says so when the email did not go out, and lets them retry at once", async () => {
    mailOk = false;
    db.rpc.mockResolvedValue({ data: "send", error: null });
    expect((await subscribe(post({ email: "a@x.co" }))).status).toBe(502);
    expect(db.updates).toEqual([{ confirm_sent_at: null }]);
  });
  it("refuses bad keys, bad input and too many", async () => {
    expect((await subscribe(post({ email: "a@x.co" }, null))).status).toBe(401);
    expect((await subscribe(post("nope"))).status).toBe(400);
    expect((await subscribe(post({ email: "nope" }))).status).toBe(422);
    expect((await subscribe(post("x".repeat(6000)))).status).toBe(413);
    expect(db.rpc).not.toHaveBeenCalled();
    db.rpc.mockResolvedValue({ data: "unknown_key", error: null });
    expect((await subscribe(post({ email: "a@x.co" }))).status).toBe(401);
    db.rpc.mockResolvedValue({ data: "rate_limited", error: null });
    expect((await subscribe(post({ email: "a@x.co" }))).status).toBe(429);
    vi.stubEnv("NEWSLETTER_SITE_URL", "");
    expect((await subscribe(post({ email: "a@x.co" }))).status).toBe(503);
    expect(mails).toHaveLength(0);
  });
});

describe("confirm", () => {
  it("passes the result on", async () => {
    for (const data of ["confirmed", "already", "expired", "invalid"]) {
      db.rpc.mockResolvedValue({ data, error: null });
      expect(await (await confirm(post({ token: "t".repeat(43) }))).json()).toEqual({ result: data });
    }
  });
  it("does not trouble the database with nonsense", async () => {
    expect(await (await confirm(post({ token: "short" }))).json()).toEqual({ result: "invalid" });
    expect(await (await confirm(post("nope"))).json()).toEqual({ result: "invalid" });
    expect((await confirm(post({ token: "t".repeat(43) }, "bad"))).status).toBe(401);
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
