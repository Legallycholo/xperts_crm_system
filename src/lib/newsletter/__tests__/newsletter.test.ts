import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmLink } from "../config";
import { confirmEmail, renderBody, renderIssue, UNSUBSCRIBE } from "../render";
import { sendIssue } from "../send";
import { parseSignup } from "../signup";
import { reconcile, settleSends } from "../sync";
import { hashConfirmToken, looksLikeConfirmToken, newConfirmToken } from "../tokens";
import { fakeDb, fakeResend, type Hit } from "./fake";

describe("sign-up", () => {
  it("accepts real addresses in lowercase", () => {
    expect(parseSignup({ email: "  Jo.Smith+news@Example.CO.uk " })).toEqual({ email: "jo.smith+news@example.co.uk", source: "website" });
  });
  it.each([undefined, null, "x", {}, { email: 5 }, { email: "a@b" }, { email: "a b@c.com" }, { email: "a@c.com,b@c.com" }, { email: "<a@c.com>" }, { email: "a@c.com\nBcc: x@y.com" }, { email: `${"a".repeat(320)}@c.com` }])("refuses %j", (body) => {
    expect(parseSignup(body)).toHaveProperty("error");
  });
  it("makes links that are long, different and only stored as a hash", () => {
    const t = newConfirmToken();
    expect(looksLikeConfirmToken(t)).toBe(true);
    expect(newConfirmToken()).not.toBe(t);
    expect(hashConfirmToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(looksLikeConfirmToken(`${t}x`)).toBe(false);
  });
});

describe("the email", () => {
  it("understands the small format", () => {
    const { html, text } = renderBody("# Hi\n\nOne **big** [site](https://x.co/a?b=1&c=2)\nline two\n\n- a\n- b\n\n[button: Call](tel:+1800)");
    expect(html).toContain("<h1 ");
    expect(html).toContain("<strong>big</strong>");
    expect(html).toContain('href="https://x.co/a?b=1&amp;c=2"');
    expect(html).toContain("<br>line two");
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html).toContain('href="tel:+1800"');
    expect(text).toBe("HI\n\nOne big site (https://x.co/a?b=1&c=2)\nline two\n\n- a\n- b\n\nCall: tel:+1800");
  });
  it("never lets typed text become code, a bad link or a placeholder", () => {
    const { html } = renderBody('<script>alert(1)</script> [x](javascript:alert(1)) [y](https://a.co"onclick=1) {{{RESEND_UNSUBSCRIBE_URL}}}\n[button: z](javascript:alert)');
    expect(html).not.toContain("<script");
    expect(html).not.toContain('href="javascript');
    expect(html).not.toContain('"onclick');
    expect(html).not.toContain("{{");
  });
  it("always has the postal address and an unsubscribe link", () => {
    const mail = renderIssue({ subject: "Hi {{{x}}}", preview: "", body: "Hello" });
    for (const part of [mail.html, mail.text]) {
      expect(part).toContain(UNSUBSCRIBE);
      expect(part).toContain("2193 Gateway Trl, Ellenwood, GA 30294");
    }
    expect(mail.subject).toBe("Hi {x}");
  });
  it("puts the confirm link on the business website", () => {
    vi.stubEnv("NEWSLETTER_SITE_URL", "https://www.example.com/");
    expect(confirmLink("abc")).toBe("https://www.example.com/newsletter/confirm?token=abc");
    expect(confirmEmail(confirmLink("abc")!).text).toContain("https://www.example.com/newsletter/confirm?token=abc");
    vi.stubEnv("NEWSLETTER_SITE_URL", "example");
    expect(confirmLink("abc")).toBeNull();
    vi.unstubAllEnvs();
  });
});

const NOW = new Date("2026-12-24T12:00:00Z");
const person = (email: string, over = {}) => ({ id: email, company_id: "c", email, status: "subscribed", confirmed_at: "2026-12-01T00:00:00Z", resend_contact_id: null, ...over });
const issue = (over = {}) => ({ id: "i", company_id: "c", subject: "Hi", preview: "", body: "Hello", status: "draft", broadcast_id: null, claimed_at: null, recipients: 0, ...over });
const isSend = (h: Hit) => h.path === "/broadcasts/b1/send";

describe("sending", () => {
  beforeEach(() => {
    vi.stubEnv("EMAIL_API_KEY", "k");
    vi.stubEnv("NEWSLETTER_FROM", "Wash <n@x.co>");
    vi.stubEnv("NEWSLETTER_SITE_URL", "https://x.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "s");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const setup = (people: object[], answer?: Parameters<typeof fakeResend>[0], over = {}) => {
    const db = fakeDb({ newsletter_issues: [issue(over)], newsletter_subscribers: people as Record<string, unknown>[] });
    const resend = fakeResend(answer);
    vi.stubGlobal("fetch", resend.fetcher);
    return { ...db, resend, row: db.tables.newsletter_issues[0] };
  };

  it("copies confirmed people to Resend, then sends once", async () => {
    const t = setup([person("a@x.co"), person("p@x.co", { status: "pending" }), person("u@x.co", { status: "unsubscribed" })]);
    expect(await sendIssue(t.admin, "c", "i")).toEqual({ ok: true, recipients: 1 });
    expect(t.resend.hits.filter((h) => h.path === "/contacts").map((h) => h.body?.email)).toEqual(["a@x.co"]);
    expect(t.resend.hits.find((h) => h.path === "/broadcasts")?.body).toMatchObject({ segment_id: "seg1", from: "Wash <n@x.co>", subject: "Hi" });
    expect(t.row).toMatchObject({ status: "sent", broadcast_id: "b1", recipients: 1 });
  });
  it("sends once when Send is pressed twice", async () => {
    const t = setup([person("a@x.co")]);
    const both = await Promise.all([sendIssue(t.admin, "c", "i"), sendIssue(t.admin, "c", "i")]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(t.resend.count("POST", /\/send$/)).toBe(1);
  });
  it("does not send another company's issue", async () => {
    const t = setup([person("a@x.co")]);
    expect((await sendIssue(t.admin, "other", "i")).ok).toBe(false);
    expect(t.resend.hits).toHaveLength(0);
  });
  it.each([
    ["nobody confirmed", [], undefined, {}],
    ["empty text", [person("a@x.co")], undefined, { body: "  " }],
    ["contact limit reached", [person("a@x.co")], (h: Hit): [number, unknown] | undefined => (h.path.startsWith("/contacts") ? [403, { name: "limit" }] : undefined), {}],
    ["broadcast not accepted", [person("a@x.co")], (h: Hit): [number, unknown] | undefined => (h.path === "/broadcasts" ? [422, {}] : undefined), {}],
    ["send refused", [person("a@x.co")], (h: Hit): [number, unknown] | undefined => (isSend(h) ? [403, {}] : undefined), {}],
  ])("goes back to a draft when it is certain nobody got it: %s", async (_n, people, answer, over) => {
    const t = setup(people, answer, over);
    expect((await sendIssue(t.admin, "c", "i")).ok).toBe(false);
    expect(t.row).toMatchObject({ status: "draft", broadcast_id: null });
  });
  it.each(["no answer", "server error"])("never sends again on a guess: %s", async (kind) => {
    const t = setup([person("a@x.co")], (h) => {
      if (!isSend(h)) return undefined;
      if (kind === "no answer") throw new Error("timeout");
      return [500, {}];
    });
    expect((await sendIssue(t.admin, "c", "i")).ok).toBe(false);
    expect(t.row).toMatchObject({ status: "sending", broadcast_id: "b1" });
    expect((await sendIssue(t.admin, "c", "i")).ok).toBe(false);
    expect(t.resend.count("POST", /\/send$/)).toBe(1);
  });

  const stuck = { status: "sending", broadcast_id: "b1", claimed_at: "2026-12-24T11:00:00.000Z" };
  it("settles an unclear send by asking Resend", async () => {
    const went = setup([], undefined, stuck);
    await settleSends(went.admin, "c", NOW);
    expect(went.row.status).toBe("sent");

    const not = setup([], (h) => (h.method === "GET" ? [200, { status: "draft" }] : undefined), stuck);
    await settleSends(not.admin, "c", NOW);
    expect(not.row).toMatchObject({ status: "draft", broadcast_id: null });
    expect(not.resend.count("DELETE", /\/broadcasts\/b1$/)).toBe(1);

    const silent = setup([], () => [500, {}], stuck);
    await settleSends(silent.admin, "c", NOW);
    expect(silent.row.status).toBe("sending");

    const fresh = setup([], undefined, { ...stuck, claimed_at: "2026-12-24T11:55:00.000Z" });
    await settleSends(fresh.admin, "c", NOW);
    expect(fresh.row.status).toBe("sending");
  });
  it("brings someone back who left and confirmed again", async () => {
    const t = setup([person("a@x.co")], (h) => (h.path === "/contacts" ? [409, {}] : undefined));
    expect((await sendIssue(t.admin, "c", "i")).ok).toBe(true);
    expect(t.resend.hits.find((h) => h.method === "PATCH")?.body).toEqual({ unsubscribed: false });
    expect(t.resend.count("POST", /\/contacts\/a%40x\.co\/segments\/seg1$/)).toBe(1);
  });
  it("waits and asks again when it goes too fast", async () => {
    vi.useFakeTimers();
    let first = true;
    const t = setup([person("a@x.co")], (h) => (h.path === "/contacts" && first ? ((first = false), [429, {}]) : undefined));
    const done = sendIssue(t.admin, "c", "i");
    await vi.runAllTimersAsync();
    vi.useRealTimers();
    expect((await done).ok).toBe(true);
    expect(t.resend.count("POST", /^\/contacts$/)).toBe(2);
  });

  const inResend = { resend_contact_id: "c1" };
  const results = (h: Hit): [number, unknown] | undefined => {
    const list = (data: object[]): [number, unknown] => [200, { data: data.map((d, i) => ({ id: String(i), ...d })), has_more: false }];
    if (h.path.startsWith("/contacts?")) return list([{ email: "left@x.co", unsubscribed: true }, { email: "new@x.co", unsubscribed: true }, { email: "stays@x.co", unsubscribed: false }]);
    if (h.path.includes("type=delivered")) return list([{ email: "left@x.co" }, { email: "stays@x.co" }]);
    if (h.path.includes("type=bounced")) return list([{ email: "dead@x.co", bounce_type: "permanent" }, { email: "stays@x.co", bounce_type: "transient" }]);
    if (h.path.includes("type=complained")) return list([{ email: "angry@x.co" }]);
    return undefined;
  };
  const sent = { status: "sent", broadcast_id: "b1", sent_at: "2026-12-20T00:00:00Z", delivered: 9 };
  it("copies unsubscribes, bounces and spam reports back", async () => {
    const t = setup([person("left@x.co", inResend), person("stays@x.co", inResend), person("dead@x.co", inResend), person("angry@x.co", inResend), person("new@x.co", { ...inResend, confirmed_at: "2999-01-01T00:00:00Z" })], results, sent);
    t.tables.newsletter_settings = [{ company_id: "c", segment_id: "seg1" }];
    expect(await reconcile(t.admin, "c", NOW)).toBe(true);
    expect(Object.fromEntries(t.tables.newsletter_subscribers.map((s) => [s.email, s.status]))).toEqual({ "left@x.co": "unsubscribed", "stays@x.co": "subscribed", "dead@x.co": "bounced", "angry@x.co": "complained", "new@x.co": "subscribed" });
    expect(t.row).toMatchObject({ delivered: 2, bounced: 2, complained: 1, unsubscribed: 0 });
  });
  it("keeps the old numbers when Resend cannot be read", async () => {
    const t = setup([person("left@x.co", inResend)], (h) => (h.method === "GET" ? [500, {}] : undefined), sent);
    t.tables.newsletter_settings = [{ company_id: "c", segment_id: "seg1" }];
    expect(await reconcile(t.admin, "c", NOW)).toBe(false);
    expect(t.row.delivered).toBe(9);
    expect(t.tables.newsletter_subscribers[0].status).toBe("subscribed");
  });
});
