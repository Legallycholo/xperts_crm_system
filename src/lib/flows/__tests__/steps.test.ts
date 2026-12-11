import { describe, expect, it } from "vitest";
import { describeStep, parseSteps } from "../steps";

describe("flow steps", () => {
  it("accepts a valid sequence and trims text", () => {
    const steps = parseSteps([{ type: "email", subject: " Hi ", body: " Hello " }, { type: "wait", days: 3 }, { type: "task", text: "Call them" }]);
    expect(steps).toEqual([{ type: "email", subject: "Hi", body: "Hello" }, { type: "wait", days: 3 }, { type: "task", text: "Call them" }]);
  });
  it("rejects empty, oversized and malformed input", () => {
    expect(parseSteps([])).toBeNull();
    expect(parseSteps("x")).toBeNull();
    expect(parseSteps(Array.from({ length: 21 }, () => ({ type: "wait", days: 1 })))).toBeNull();
    expect(parseSteps([{ type: "wait", days: 0 }])).toBeNull();
    expect(parseSteps([{ type: "wait", days: 1.5 }])).toBeNull();
    expect(parseSteps([{ type: "email", subject: "", body: "x" }])).toBeNull();
    expect(parseSteps([{ type: "sms", text: "x" }])).toBeNull();
    expect(parseSteps([null])).toBeNull();
  });
  it("describes steps", () => {
    expect(describeStep({ type: "wait", days: 1 })).toBe("Wait 1 day");
    expect(describeStep({ type: "wait", days: 2 })).toBe("Wait 2 days");
  });
});
