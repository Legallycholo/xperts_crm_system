import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminClient } from "../../supabase/admin";
import { alertsEmail, briefingDue, lastWeeks } from "../briefing";
import { sendDailyEmails } from "../daily";

const MONDAY = new Date("2026-12-21T15:00:00Z");

type Call = { table: string; op: string; values?: Record<string, unknown> };
/** A tiny stand-in for the database: answers by table name and records every update. */
function fakeAdmin(over: Record<string, unknown[]> = {}) {
  const calls: Call[] = [];
  const rows: Record<string, unknown[]> = {
    notification_prefs: [
      { company_id: "c", user_id: "in", weekly_briefing_email: true, alert_emails: true, last_briefing_on: null },
      { company_id: "c", user_id: "left", weekly_briefing_email: true, alert_emails: true, last_briefing_on: null },
      { company_id: "c", user_id: "done", weekly_briefing_email: true, alert_emails: false, last_briefing_on: "2026-12-21" },
    ],
    companies: [{ id: "c", name: "Wash Co\nFake: line", timezone: "America/Chicago" }],
    memberships: [{ user_id: "in" }, { user_id: "done" }],
    profiles: [{ id: "in", email: "in@example.com" }, { id: "left", email: "left@example.com" }, { id: "done", email: "done@example.com" }],
    recommendations: [{ subject: "Raise budget" }],
    alerts: [{ id: "a1", title: "Clicks dropped", body: "Down 70%." }],
    finance_lines: [{ month: "2026-12-01", kind: "income", label: "Cash", amount: 900, entries: 2 }],
    lead_quality: [{ source: "x", contacts: 4, paying: 1, income: 10 }],
    ...over,
  };
  const query = (table: string) => {
    const call: Call = { table, op: "select" };
    calls.push(call);
    let single = false;
    const q: unknown = new Proxy({}, {
      get: (_t, key) => {
        if (key === "then") return (done: (v: unknown) => void) => done({ data: single ? (rows[table]?.[0] ?? null) : (rows[table] ?? []), error: null });
        return (arg: Record<string, unknown>) => {
          if (key === "maybeSingle") single = true;
          if (key === "update") Object.assign(call, { op: "update", values: arg });
          return q;
        };
      },
    });
    return q;
  };
  return { admin: { from: query, rpc: query } as unknown as AdminClient, calls };
}

describe("when the weekly email goes out", () => {
  it("is Monday, or Tuesday as a second chance, once a week", () => {
    expect(briefingDue("2026-12-21", null)).toBe(true);
    expect(briefingDue("2026-12-22", "2026-12-14")).toBe(true);
    expect(briefingDue("2026-12-22", "2026-12-21")).toBe(false);
    expect(briefingDue("2026-12-23", null)).toBe(false);
    expect(briefingDue("2026-12-27", null)).toBe(false);
    expect(lastWeeks("2026-12-22")).toEqual({ week: { start: "2026-12-14", end: "2026-12-20" }, before: { start: "2026-12-07", end: "2026-12-13" } });
  });
});

describe("sending", () => {
  const sent: { to: string; subject: string; text: string }[] = [];
  let ok = true;
  beforeEach(() => {
    sent.length = 0;
    ok = true;
    vi.stubEnv("EMAIL_API_KEY", "k");
    vi.stubEnv("EMAIL_FROM", "a@b.c");
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => (sent.push(JSON.parse(String(init.body))), new Response("{}", { status: ok ? 200 : 500 })));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("writes only to current members who asked and have not had it yet", async () => {
    const { admin } = fakeAdmin();
    expect(await sendDailyEmails(admin, MONDAY)).toEqual({ sent: 2, failed: 0 });
    expect(sent.map((s) => [s.to, s.subject])).toEqual([["in@example.com", "Your week: Wash Co Fake: line"], ["in@example.com", "Clicks dropped"]]);
    expect(sent[0].text).toContain("Came in: $900");
    expect(sent[0].text).toContain("- Raise budget");
    expect(sent[0].text).not.toContain("\nFake:");
  });
  it("does not send twice when another run claimed it", async () => {
    const { admin } = fakeAdmin({ alerts: [] });
    const from = admin.from.bind(admin) as (t: string) => { select: unknown; update: unknown };
    let first = true;
    (admin as { from: unknown }).from = (t: string) => {
      if (t !== "notification_prefs" || first) return ((first = first && t !== "notification_prefs"), from(t));
      return from("nothing");
    };
    expect(await sendDailyEmails(admin, MONDAY)).toEqual({ sent: 0, failed: 0 });
  });
  it("gives a failed email another chance", async () => {
    ok = false;
    const { admin, calls } = fakeAdmin();
    expect(await sendDailyEmails(admin, MONDAY)).toEqual({ sent: 0, failed: 2 });
    const updates = calls.filter((c) => c.op === "update").map((c) => c.values);
    expect(updates).toContainEqual({ last_briefing_on: null });
    expect(updates).toContainEqual({ emailed_at: null });
  });
  it("sends nothing on other days without alerts, without data, or without an email key", async () => {
    expect((await sendDailyEmails(fakeAdmin({ alerts: [] }).admin, new Date("2026-12-24T15:00:00Z"))).sent).toBe(0);
    vi.stubEnv("EMAIL_API_KEY", "");
    expect((await sendDailyEmails(fakeAdmin().admin, MONDAY)).sent).toBe(0);
    expect(sent).toHaveLength(0);
  });
  it("counts the alerts in the subject", () => {
    expect(alertsEmail("Co", [{ title: "A", body: "" }, { title: "B", body: "" }, { title: "C", body: "" }], "x").subject).toBe("A and 2 more");
  });
});
