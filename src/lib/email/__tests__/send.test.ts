import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "../send";

describe("sendEmail", () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.stubEnv("EMAIL_API_KEY", "secret-key");
    vi.stubEnv("EMAIL_FROM", "Test <no-reply@example.com>");
    log = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("posts the email to Resend", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    expect(await sendEmail("a@example.com", "Hi", "Body")).toBe(true);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(String(init?.body))).toEqual({ from: "Test <no-reply@example.com>", to: "a@example.com", subject: "Hi", text: "Body" });
    expect(log).not.toHaveBeenCalled();
  });

  it("reports a refusal without logging the address or the key", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ name: "validation_error", message: "a@example.com is bad" }), { status: 403 }));
    expect(await sendEmail("a@example.com", "Hi", "Body")).toBe(false);
    expect(log).toHaveBeenCalledWith("email not sent", 403, "validation_error");
  });

  it("sends nothing when the sender or key is missing", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    vi.stubEnv("EMAIL_FROM", "");
    expect(await sendEmail("a@example.com", "Hi", "Body")).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
